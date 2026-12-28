# Lus par deployer.sh et par dns/
output "domaine" { value = var.domaine }
output "image" { value = var.image }
output "ssh_hote" { value = var.vps_ipv4 }
output "ssh_port" { value = var.ssh_port }
output "ssh_utilisateur" { value = var.ssh_utilisateur }
output "ssh_cle" { value = var.ssh_cle }
output "vps_ipv6" { value = var.vps_ipv6 }
output "zone_dns" {
  value = var.zone_dns
  precondition {
    condition     = var.zone_dns == "" || var.domaine == var.zone_dns || endswith(var.domaine, ".${var.zone_dns}")
    error_message = "domaine doit être zone_dns, ou l'un de ses sous-domaines."
  }
}
