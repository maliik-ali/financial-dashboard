/** Synthetic N26-style text. No real person, IBAN, or statement is represented here. */
export const SAMPLE_PERSONAL_STATEMENT = `N26 Bank GmbH
Kontoauszug
Space: Personal
IBAN: DE00 0000 0000 0000 0000 00
BIC: NTSBDEB1XXX
Zeitraum: 01.03.2026 - 31.03.2026
Kontostand zum 01.03.2026: 3.200,00 EUR
Kontostand zum 31.03.2026: 6.047,26 EUR

Umsätze
Buchungsdatum Wertstellung Auftraggeber/Empfänger Buchungstext Betrag
01.03.2026 01.03.2026 Familienkasse Gutschrift Kindergeld Kinderzuschlag +1.987,00 EUR
02.03.2026 02.03.2026 Hausverwaltung Beispiel Lastschrift Miete warm -1.338,00 EUR
02.03.2026 02.03.2026 Garage Mitte GmbH Lastschrift Stellplatz -90,00 EUR
03.03.2026 03.03.2026 AOK Nordost Lastschrift Beitrag Krankenversicherung -403,70 EUR
03.03.2026 03.03.2026 Vodafone GmbH Lastschrift Mobilfunk Rechnung -44,99 EUR
04.03.2026 04.03.2026 Deutsche Telekom Lastschrift Internet Festnetz -39,99 EUR
05.03.2026 05.03.2026 Lidl Berlin Filiale 12 Kartenzahlung Einkauf -18,42 EUR
05.03.2026 05.03.2026 Lidl Berlin Filiale 12 Kartenzahlung Einkauf -6,10 EUR
06.03.2026 06.03.2026 ALDI Nord Kartenzahlung -22,30 EUR
07.03.2026 07.03.2026 Khan Supermarkt Kartenzahlung Lebensmittel -31,80 EUR
08.03.2026 08.03.2026 Mustafas Kebab Kartenzahlung Restaurant -14,50 EUR
09.03.2026 09.03.2026 Shell Station Berlin Kartenzahlung Diesel -68,40 EUR
10.03.2026 10.03.2026 EasyPark GmbH Lastschrift Parking -4,50 EUR
11.03.2026 11.03.2026 xAI Grok Lastschrift Subscription -30,00 EUR
12.03.2026 12.03.2026 Stripe Fees Lastschrift -2,15 EUR
13.03.2026 13.03.2026 Amazon EU Sa rl Kartenzahlung -24,99 EUR
15.03.2026 15.03.2026 Agentur für Arbeit Gutschrift ALG 1 +1.200,00 EUR
18.03.2026 18.03.2026 Payoneer Gutschrift LSAT Project +2.400,00 EUR
20.03.2026 20.03.2026 Deutsche Bank ATM Bargeldabhebung -200,00 EUR
22.03.2026 22.03.2026 N26 An Savings Umbuchung -500,00 EUR
25.03.2026 25.03.2026 N26 Von Business Umbuchung +150,00 EUR
28.03.2026 28.03.2026 Deutsche Bahn Kartenzahlung Berlin-Hamburg -49,90 EUR
`;

export const SAMPLE_BLOCK_STATEMENT = `N26 Bank GmbH
Kontoauszug
Space: Business
Zeitraum: 01.06.2026 - 30.06.2026

Umsätze
04.06.2026
Payoneer
Gutschrift
LSAT Project
+1.800,00 EUR
04.06.2026
Stripe Fees
Lastschrift
-3,20 EUR
`;

export const SAMPLE_COLUMNAR_STATEMENT = `N26 Bank GmbH
Kontoauszug
Space: Personal
Umsätze
01.03.2026
02.03.2026
03.03.2026
Familienkasse
Hausverwaltung Beispiel
Lidl Berlin
Gutschrift
Lastschrift
Kartenzahlung
Kindergeld Kinderzuschlag
Miete warm
Einkauf
+1.987,00 EUR
-1.338,00 EUR
-18,42 EUR
`;
