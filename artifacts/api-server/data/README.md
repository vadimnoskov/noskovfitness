# Bundled data

- `us-zips.tsv.gz`: US ZIP code centers for nearby pods (decision 0037). One line per ZIP: `zip, latitude, longitude, city, state` (tab separated, 3 decimals). Made from the `zipcodes` npm package 8.0.0 (BSD license, Copyright (c) 2007 Dav Glass). The build inlines it into the server.
