terraform {
  required_version = ">= 1.5"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = { app = var.name }
  }
}

data "aws_vpc" "default" {
  default = true
}

# Not every availability zone offers every instance type
data "aws_ec2_instance_type_offerings" "this" {
  location_type = "availability-zone"

  filter {
    name   = "instance-type"
    values = [var.instance_type]
  }
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
  filter {
    name   = "default-for-az"
    values = ["true"]
  }
  filter {
    name   = "availability-zone"
    values = data.aws_ec2_instance_type_offerings.this.locations
  }
}

data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

# Allocated before the instance so the first boot already knows the public URL
resource "aws_eip" "this" {
  domain = "vpc"
}

locals {
  host = var.domain != "" ? var.domain : "${aws_eip.this.public_ip}.sslip.io"
}

resource "aws_security_group" "this" {
  name_prefix = "${var.name}-"
  description = "MemTrace: HTTP and HTTPS only, shell access goes through SSM"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "HTTP: certificate challenge and redirect to HTTPS"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = var.allowed_cidrs
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# --- Backups ---------------------------------------------------------------

resource "aws_s3_bucket" "backups" {
  bucket_prefix = "${var.name}-backups-"
}

resource "aws_s3_bucket_public_access_block" "backups" {
  bucket                  = aws_s3_bucket.backups.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id

  rule {
    id     = "expire"
    status = "Enabled"
    filter {}
    expiration {
      days = var.backup_retention_days
    }
  }
}

# The Helm chart takes an access key for S3, so the backup jobs get a user limited to this bucket
resource "aws_iam_user" "backups" {
  name = "${var.name}-backups-${var.region}"
}

resource "aws_iam_user_policy" "backups" {
  name = "backups"
  user = aws_iam_user.backups.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["s3:ListBucket"], Resource = aws_s3_bucket.backups.arn },
      { Effect = "Allow", Action = ["s3:GetObject", "s3:PutObject"], Resource = "${aws_s3_bucket.backups.arn}/*" },
    ]
  })
}

resource "aws_iam_access_key" "backups" {
  user = aws_iam_user.backups.name
}

# Kept out of user_data, which anyone allowed to describe the instance can read
resource "aws_ssm_parameter" "backup_key" {
  name = "/${var.name}/backup-s3"
  type = "SecureString"
  value = jsonencode({
    accessKeyId     = aws_iam_access_key.backups.id
    secretAccessKey = aws_iam_access_key.backups.secret
  })
}

# --- Instance --------------------------------------------------------------

resource "aws_iam_role" "instance" {
  name = "${var.name}-instance-${var.region}"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "ec2.amazonaws.com" } }]
  })
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy" "backup_key" {
  name = "read-backup-key"
  role = aws_iam_role.instance.id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = ["ssm:GetParameter"], Resource = aws_ssm_parameter.backup_key.arn }]
  })
}

resource "aws_iam_instance_profile" "instance" {
  name = aws_iam_role.instance.name
  role = aws_iam_role.instance.name
}

resource "aws_instance" "this" {
  ami                         = data.aws_ssm_parameter.ubuntu.value
  instance_type               = var.instance_type
  subnet_id                   = sort(data.aws_subnets.default.ids)[0]
  vpc_security_group_ids      = [aws_security_group.this.id]
  iam_instance_profile        = aws_iam_instance_profile.instance.name
  associate_public_ip_address = true
  disable_api_termination     = var.termination_protection

  # Hop limit 1: pods cannot reach the instance role credentials
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = var.disk_gb
    encrypted   = true
  }

  user_data = join("\n", [
    "#!/usr/bin/env bash",
    "cat >/etc/memtrace.env <<'EOF'",
    "MEMTRACE_HOST=${local.host}",
    "MEMTRACE_VERSION=${var.memtrace_version}",
    "ACME_EMAIL=${var.acme_email}",
    "AWS_REGION=${var.region}",
    "BACKUP_BUCKET=${aws_s3_bucket.backups.bucket}",
    "BACKUP_KEY_PARAMETER=${aws_ssm_parameter.backup_key.name}",
    "EOF",
    file("${path.module}/bootstrap.sh"),
  ])

  tags = { Name = var.name }

  # The data lives on the root disk: a newer AMI or bootstrap script must not replace the instance
  lifecycle {
    ignore_changes = [ami, user_data]
  }
}

resource "aws_eip_association" "this" {
  instance_id   = aws_instance.this.id
  allocation_id = aws_eip.this.id
}
