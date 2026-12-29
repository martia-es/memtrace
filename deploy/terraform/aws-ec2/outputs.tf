output "url" {
  value = "https://${local.host}"
}

output "public_ip" {
  value = aws_eip.this.public_ip
}

output "shell" {
  description = "Opens a shell on the instance (needs the AWS Session Manager plugin)"
  value       = "aws ssm start-session --region ${var.region} --target ${aws_instance.this.id}"
}

output "redirect_uris" {
  description = "Register the one of each login provider you use"
  value = {
    google    = "https://${local.host}/api/auth/callback/google"
    microsoft = "https://${local.host}/api/auth/callback/microsoft-entra-id"
    oidc      = "https://${local.host}/api/auth/callback/oidc"
  }
}

output "backup_bucket" {
  value = aws_s3_bucket.backups.bucket
}
