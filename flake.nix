{
  description = "OpenSignup development tools";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs =
    { nixpkgs, ... }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
    in
    {
      devShells = nixpkgs.lib.genAttrs systems (
        system:
        let
          pkgs = import nixpkgs { inherit system; };
          tools = with pkgs; [
            nodejs_22
            corepack_22
            docker-client
            docker-compose
            openssl
            kubernetes-helm
            jq
            actionlint
          ];
          signup = pkgs.writeShellApplication {
            name = "signup";
            runtimeInputs = tools ++ [
              pkgs.coreutils
              pkgs.gnused
            ];
            text = builtins.readFile ./scripts/dev.sh;
          };
        in
        {
          default = pkgs.mkShellNoCC {
            packages = tools ++ [ signup ];
            COREPACK_ENABLE_DOWNLOAD_PROMPT = "0";
            shellHook = ''
              echo "OpenSignup: signup help lists setup, build, test and Compose commands."
            '';
          };
        }
      );
    };
}
