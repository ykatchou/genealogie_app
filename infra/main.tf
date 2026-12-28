# Le VPS est commandé à la main : rien ici ne peut le créer, le réinstaller ni le résilier.

# Docker, pare-feu, mises à jour, SSH par clé, dossier des données. Relancé si le script ou le serveur change ; sans effet s'il a déjà servi.
resource "terraform_data" "preparation" {
  triggers_replace = [var.vps_ipv4, var.ssh_port, filesha256("${path.module}/preparer.sh")]

  provisioner "local-exec" {
    command = "\"$MODULE/ssh.sh\" \"$SUDO env SSH_PORT=$SSH_PORT bash -s\" < \"$MODULE/preparer.sh\""
    environment = {
      MODULE          = abspath(path.module)
      SSH_HOTE        = var.vps_ipv4
      SSH_PORT        = var.ssh_port
      SSH_UTILISATEUR = var.ssh_utilisateur
      SSH_CLE         = var.ssh_cle
      SUDO            = var.ssh_utilisateur == "root" ? "" : "sudo" # absent de certains serveurs livrés en root ; preparer.sh l'installe
    }
  }
}
