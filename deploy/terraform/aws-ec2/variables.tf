variable "region" {
  description = "AWS region"
  type        = string
  default     = "eu-west-1"
}

variable "name" {
  description = "Prefix for the resource names"
  type        = string
  default     = "memtrace"
}

variable "instance_type" {
  description = "m7i-flex.large (8 GB) is Free Tier eligible; t3.xlarge (16 GB) is the suggested size for real use"
  type        = string
  default     = "m7i-flex.large"
}

variable "disk_gb" {
  description = "Root disk size. It holds the databases"
  type        = number
  default     = 100
}

variable "domain" {
  description = "Your domain, with an A record pointing to the public IP. Empty uses <ip>.sslip.io"
  type        = string
  default     = ""
}

variable "acme_email" {
  description = "Email for Let's Encrypt expiry notices (optional)"
  type        = string
  default     = ""
}

variable "memtrace_version" {
  description = "Git tag to install: the chart and the images of that release"
  type        = string
  default     = "v0.6.3"
}

variable "allowed_cidrs" {
  description = "Who can reach HTTPS. Your agents must be included: they send traces to this URL"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "backup_retention_days" {
  description = "Days a backup stays in S3"
  type        = number
  default     = 30
}

variable "termination_protection" {
  description = "Blocks deleting the instance (and its data). Set to false and apply before terraform destroy"
  type        = bool
  default     = true
}
