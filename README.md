# GastroMapa Catalunya

Prototip d'una agenda gastronòmica amb mapa interactiu de Catalunya, pensada per compartir-la entre dues persones.

## Versió 2
- Mapa Leaflet amb cartografia OpenStreetMap.
- Alta, edició i eliminació de restaurants.
- Geocodificació d'adreces amb Nominatim.
- Estats pendent / visitat.
- **Favorits funcionals:** es poden marcar i desmarcar des de la fitxa; es mostren en groc i es poden filtrar.
- Cerca per nom, municipi i tipus de cuina.
- Dades locals conservades en actualitzar la versió.
- Camps de dades preparats per associar restaurants a un espai compartit (`householdId`) i registrar autoria/actualitzacions.
- Esquema inicial de Supabase a `supabase/schema.sql` amb usuaris, espais compartits, restaurants, visites i polítiques RLS.

## Límit actual
Aquesta continua sent una **versió local**: les dades es desen al navegador (`localStorage`). Encara no hi ha inici de sessió ni sincronització entre dispositius/persones. L'esquema SQL és una base de treball, no una connexió activa. Cal crear el projecte Supabase i implementar el flux segur d'invitacions abans de compartir dades.

## Executar localment
Des de la carpeta del projecte:

```bash
python -m http.server 8080
```

Obre `http://localhost:8080`.

## Serveis externs
- Mapa: OpenStreetMap contributors.
- Geocodificació: Nominatim. Cal respectar-ne la política d'ús i evitar peticions massives.

## Proper pas per publicar-la
1. Crear el projecte Supabase.
2. Executar i revisar `supabase/schema.sql` al SQL Editor.
3. Configurar Auth, invitacions a l'espai compartit i Storage per a fotografies.
4. Substituir l'emmagatzematge local per sincronització Supabase.
