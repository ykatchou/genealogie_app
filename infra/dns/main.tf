# Facultatif : fait mener le domaine au serveur, quand la zone DNS est chez OVH. À lancer après l'infrastructure, dont il lit les réglages.
terraform {
  required_version = ">= 1.5"
  required_providers {
    ovh = {
      source  = "ovh/ovh"
      version = "~> 2.27"
    }
  }
}

# Clés : ~/.ovh.conf ou variables OVH_*, jamais ici (voir ../README.md)
provider "ovh" {
  endpoint = "ovh-eu"
}

data "terraform_remote_state" "infra" {
  backend = "local"
  config  = { path = "${path.module}/../terraform.tfstate" }
}

locals {
  infra    = data.terraform_remote_state.infra.outputs
  zone     = local.infra.zone_dns
  adresses = { for type, ip in { A = local.infra.ssh_hote, AAAA = local.infra.vps_ipv6 } : type => ip if ip != "" }
}

resource "ovh_domain_zone_record" "site" {
  for_each = local.adresses
  zone     = local.zone
  # « arbre.famille.example » dans la zone « famille.example » => « arbre » ; le domaine nu => « »
  subdomain = local.infra.domaine == local.zone ? "" : trimsuffix(local.infra.domaine, ".${local.zone}")
  fieldtype = each.key
  target    = each.value
  ttl       = 300

  lifecycle {
    precondition {
      condition     = local.zone != ""
      error_message = "zone_dns est vide dans terraform.tfvars : le DNS se règle alors à la main."
    }
  }
}
