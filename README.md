# GastroMapa Catalunya

Agenda gastronòmica personal amb mapa interactiu de Catalunya.

## Versió personal
- Ús individual: no cal crear comptes ni configurar cap servidor.
- Mapa Leaflet amb cartografia OpenStreetMap.
- Alta, edició i eliminació de restaurants.
- Geocodificació d'adreces amb Nominatim.
- Estats pendent / visitat i restaurants favorits.
- Cerca per nom, municipi i tipus de cuina.
- Dades desades localment al navegador amb `localStorage`.
- Exportació i importació de còpies de seguretat en format JSON.
- Aplicació web progressiva (PWA), instal·lable en dispositius compatibles.

## Emmagatzematge i còpies de seguretat
Les dades queden guardades al navegador i dispositiu on s'utilitza l'aplicació. No hi ha sincronització automàtica entre mòbil i ordinador ni entre navegadors.

Fes servir **Còpia de seguretat** periòdicament per descarregar un fitxer JSON. Amb **Importar dades** pots recuperar-lo en aquest o un altre dispositiu. La importació substitueix la llista actual; exporta abans les dades si les vols conservar.

Es recomana instal·lar i utilitzar l'aplicació sempre des de la mateixa adreça web i navegador. Esborrar les dades del navegador pot eliminar les dades locals.

## Executar localment
Des de la carpeta del projecte:

```bash
python -m http.server 8080
```

Obre `http://localhost:8080`.

## Serveis externs
- Mapa: OpenStreetMap contributors.
- Geocodificació: Nominatim. Cal respectar-ne la política d'ús i evitar peticions massives.

## Arquitectura
No requereix Supabase, autenticació ni cap base de dades remota. El directori SQL anterior s'ha retirat perquè ja no forma part del projecte personal.
