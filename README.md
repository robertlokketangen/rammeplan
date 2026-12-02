# Rammeplanverkstaden

Ei brukaroppgåveorientert arbeidsflate for Rammeplan for kulturskolen (2025), laga med HTML, CSS og vanilje-JavaScript.

## Informasjonsarkitektur

Arbeidsflata er organisert rundt det lærarar og leiarar skal gjere, ikkje kapittelrekkjefølgja i PDF-en:

1. **Finn** – globalt søk, relevanssortering, markering av søkjeord, temafilter og direkte kjeldeopning.
2. **Forstå** – «Rammeplanen på 5 minutt» og korte forklaringar kopla til praksis.
3. **Planlegg** – fagområde, alder/nivå, organisering og tema gir relevante perspektiv og refleksjonar.
4. **Prøv ut** – undervisningssjekk koplar avkryssingar til tema i planen.
5. **Reflekter og utvikle** – refleksjonskort, kvalitetskompass og samarbeidskart.
6. **Dokumenter kjelda** – kjeldeindeks med sidetal og tilgang til original-PDF-en.

### Sidekart

```text
Start
├── Globalt søk (alltid tilgjengeleg)
├── Hurtigtilgang til tema
├── Rammeplanen på 5 minutt
└── Snarvegar til planlegging, sjekk, refleksjon og oppslag
5 minutt
└── Åtte korte introduksjonar med lenkjer vidare
Planlegg
└── Fagområde + alder/nivå + organisering + tema → forslag og refleksjon
Verktøy
├── Undervisningssjekk → tematiske koplingar
├── Refleksjonskort
├── Kvalitetskompass (struktur / prosess / resultat)
└── Samarbeidskart (ni lokale aktørar)
Oppslagsverk
├── Søk i redaksjonelle tema og full kjeldetekst
├── Filter på elleve gjennomgåande tema
├── Relevanssorterte treff → trekkspel med praksisforklaring og originaltekst
└── Import av ekstra TXT- eller JSON-materiale
```

### Wireframe

```text
┌──────────────────────────────────────────────────────────┐
│ Merke                         Start  5 min  Planlegg ...  │
├──────────────────────────────────────────────────────────┤
│ Kva treng du hjelp med i dag?                             │
│ [ Søk i rammeplanen og verktøya                    ][Søk] │
├──────────────────────────────────────────────────────────┤
│ Kjeldestatus / merking                     [Opne PDF]    │
│ Start med ei arbeidsoppgåve: fire snarvegskort           │
│ Sentrale tema: temakort             Rammeplanen på 5 min │
├──────────────────────────────────────────────────────────┤
│ Arbeidsflate: skjema / verktøy / oppslagsresultat         │
│ Filter og kjeldepeikar       │ Forklaring / indikatorar  │
└──────────────────────────────────────────────────────────┘
```

## Kjelde og søkeindeks

`source-index.js` er generert frå den opplasta fila `2025 Rammeplan for kulturskolen nynorsk 6.5.cleaned.pdf`. Tekstsidene er delte i sidebaserte oppslag med sidetal, originaltekst og lenkje til same PDF-side. Søkjet går gjennom heile indeksen og redaksjonelle temakort. Temakorta i `content.js` er praksisnære tolkingar; dei er tydeleg skilde frå sitata i kjeldeindeksen.

## Import av seinare dokument

1. Gjer PDF-en om til UTF-8-tekst lokalt, til dømes med `pdftotext -layout ny-rammeplan.pdf ny-rammeplan.txt`. Ikkje last opp dokumentet til ei ekstern teneste.
2. Opne **Oppslagsverk → Importer rammeplanmateriale**, vel TXT-fila og kontroller at avsnitta er delte fornuftig.
3. For betre overskrifter, sidetal, taggar og kjeldepeikarar: importer JSON som ei liste:

   ```json
   [
     {
       "title": "3.1.2 Medverknad",
       "text": "Avsnittstekst frå kjelda.",
       "tags": ["medverknad", "elevrolla"],
       "keywords": ["elevstemme", "deltaking"],
       "sourceRef": "Rammeplanen 2025, s. 18",
       "page": 18,
       "url": "./ny-rammeplan.pdf#page=18"
     }
   ]
   ```

4. Importerte avsnitt blir lagra i `localStorage` i den aktuelle nettlesaren. Bruk **Fjern importert innhald** før du legg inn ei ny utgåve; kjeldeindeksen frå 2025 blir verande.
5. For ei varig oppdatering av sjølve løysinga: oppdater `source-index.js` med den nye tekstuttrekkinga, juster kapittel-/sidereferansar i `content.js`, og verifiser søk mot sentrale ord og sidetal.

PDF må vere ved sida av `index.html` for at dei lokale sidelenkjene skal fungere. Løysinga har ingen byggetrinn eller tredjeparts JavaScript-avhengnader.

## Køyring og tilgjenge

Opne `index.html` i ein moderne nettlesar. For lokal utvikling kan ein òg bruke ein statisk HTTP-tenar. Løysinga brukar semantiske landemerke, tastaturvenlege kontrollar, synleg fokus, statusregionar, mobiltilpassa layout og støtte for redusert rørsle. Innhaldet er utforma med WCAG 2.2 AA som mål; verifiser fargekontrast og tastatur-/skjermlesarbruk i den aktuelle publiseringsløysinga.
