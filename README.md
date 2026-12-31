# Traefik certificate extractor

Traefik certificate extractor extracts certificates from ACME file (*acme.json*) and saves them into couple of *.pem* files so they can be used with other services.

## Usage

``` text
$ ./main.js
Options:
      --help              Show help                                    [boolean]
      --version           Show version number                          [boolean]
  -o, --directory         Output directory, creates if it doesn't exist
                                                             [string] [required]
  -e, --exclude           Exclude domain                   [array] [default: []]
  -f, --file              acme.json file                     [string] [required]
  -i, --include           Include domain                   [array] [default: []]
  -x, --exclude-provider  Exclude listed providers         [array] [default: []]
  -y, --include-provider  Only process listed providers    [array] [default: []]
  -v, --verbose           Verbose                     [boolean] [default: false]
  -w, --watch             Watch file                  [boolean] [default: false]
      --crt-ext           Certificate file extension  [string] [default: ".pem"]
      --key-ext           Key file extension          [string] [default: ".pem"]
      --cert-name         Certificate filename        [string] [default: "cert"]
      --chain-name        Certificate chain filename [string] [default: "chain"]
      --fullchain-name    Full chain filename    [string] [default: "fullchain"]
      --key-name          Key filename (RSA PRIVATE KEY)
                                                   [string] [default: "privkey"]
      --key2-name         Key filename (PRIVATE KEY)
                                                  [string] [default: "privkey2"]
      --docker            Connect to Docker to restart containers       [string]
```

## Setup

### CLI

``` bash
cd traefik-cert-extract
npm install
npm run build

node dist/main.js
# or
npm run start -- ARGUMENTS
```

### Docker

``` bash
docker run --rm -it --name traefik-extractor \
  -v $(pwd)/traefik:/config \
  -v $(pwd)/certs:/data \
  -v /var/run/docker.socket:/var/run/docker.sock \
IMAGETAG
```

``` yaml
services:
  certs:
     image: slocomptech/traefik-cert-extractor
     environment:
      ARGS: '--docker' # Enabel Docker restart via tce.enabled=true Docker label
     volumes:
      - traefik_vol:/config
      - cert_vol:/data:ro
      - /var/run/docker.sock:/var/run/docker.sock
     restart: always
```

#### Parameters

|**Parameter**|**Function**|
|:-----------:|:----------:|
|`-e ARGS="..."`|Add additional arguments for `main.js` script|
|`-v $(pwd)/traefik:/config`|Traefik volume (folder inside which is *acme.json*)|
|`-v $(pwd)/certs:/data`|Certificate volume (where certificates will be saved)|
|`-v /var/run/docker.sock:/var/run/docker.sock`|Enable access to Docker (for container restart)|


## Config volume structure

``` text
provider1
  example.org
    cert.pem
    chain.pem
    fullchain.pem
    privkey.pem (RSA PRIVATE KEY)
    privkey2.pem (PRIVATE KEY)
  sub.example.org
    cert.pem
    chain.pem
    fullchain.pem
    privkey.pem
    privkey2.pem
provider2
  example.org
    cert.pem
    chain.pem
    fullchain.pem
    privkey.pem (RSA PRIVATE KEY)
    privkey2.pem (PRIVATE KEY)
  sub.example.org
    cert.pem
    chain.pem
    fullchain.pem
    privkey.pem
    privkey2.pem
```
