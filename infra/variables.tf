variable "domaine" {
  description = "Nom de domaine du site, par exemple famille.example ou arbre.famille.example"
  type        = string
  validation {
    condition     = can(regex("^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}$", var.domaine))
    error_message = "Un nom de domaine en minuscules, sans https:// ni / final."
  }
}

variable "zone_dns" {
  description = "Zone DNS gérée par OVH, par exemple famille.example. Vide : le DNS se règle ailleurs, à la main."
  type        = string
  default     = ""
  validation {
    condition     = can(regex("^(([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,})?$", var.zone_dns))
    error_message = "Un nom de domaine en minuscules, ou rien."
  }
}

variable "vps_ipv4" {
  description = "Adresse IPv4 du VPS"
  type        = string
  validation {
    condition     = can(cidrnetmask("${var.vps_ipv4}/32"))
    error_message = "Adresse IPv4 invalide."
  }
}

variable "vps_ipv6" {
  description = "Adresse IPv6 du VPS. Vide : pas d'enregistrement AAAA."
  type        = string
  default     = ""
  validation {
    condition     = var.vps_ipv6 == "" || can(cidrhost("${var.vps_ipv6}/128", 0))
    error_message = "Adresse IPv6 invalide."
  }
}

variable "ssh_utilisateur" {
  description = "Compte SSH du VPS, avec sudo sans mot de passe : debian ou ubuntu chez OVH, root chez IONOS"
  type        = string
  default     = "debian"
  validation {
    condition     = can(regex("^[a-z_][a-z0-9_-]*$", var.ssh_utilisateur))
    error_message = "Nom de compte invalide."
  }
}

variable "ssh_port" {
  description = "Port SSH du VPS"
  type        = number
  default     = 22
}

variable "ssh_cle" {
  description = "Clé privée SSH à utiliser. Vide : celles de l'agent et de ~/.ssh/config."
  type        = string
  default     = ""
}

variable "image" {
  description = "Image publiée par GitHub : ghcr.io/<compte>/<dépôt>, en minuscules"
  type        = string
  validation {
    condition     = can(regex("^[a-z0-9.-]+(/[a-z0-9._-]+)+$", var.image))
    error_message = "En minuscules et sans version, par exemple ghcr.io/compte/depot."
  }
}
