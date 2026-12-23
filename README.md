# Albireo

[Prohlédnout město a galerii](https://richtrad.github.io/asterion-albireo-3d/) · [Procházka 3D modelem](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m4) · [Stáhnout poslední vydání](https://github.com/richtrad/asterion-albireo-3d/releases/latest)

![Zlatá kopule chrámu Auriona a Sloní věž](pohledy/107.webp)

Albireo na soutoku Královské a Měsíční řeky. Základem je stav města podle *Dálav* v roce 845 k. l. Přepínač **Y** přidává dvě osady doložené od roku 852. Ostatní změny v mladších pramenech nejsou do tohoto přepínače zahrnuty.

## Lidé a krajina

[Osm setkání a šest výhledů](https://richtrad.github.io/asterion-albireo-3d/#lide) nově doplňuje procházku. Klávesa **5** přepíná mezi [obyvateli](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m243), **6** mezi [výhledy za hradbami](https://richtrad.github.io/asterion-albireo-3d/prochazka.html?nadhled=1#m253). V nabídce procházky najdeš všechny zastávky pod názvy *Tváře Albirea* a *Za hradbami*.

- 4 636 postav včetně 153 sedících používá při pohledu zblízka osmnáct podrobných předloh. Jde o statické výjevy. K postavám můžeš přijít ze všech volně přístupných míst.
- Nové skupiny stromů a keřů, porosty na březích, zoraná pole a vápencové výchozy přecházejí na západě v členitý obzor. Rozložení porostů vychází z volného místa mezi vodou, cestami a zástavbou modelu.
- Procházka má celkem 257 zastávek. Galerie uchovává i starší podoby města. Snímky 236 až 249 vznikly z této verze modelu.

## Cesty do Albirea

[Rejstřík míst podle plánu z Dálav](https://richtrad.github.io/asterion-albireo-3d/#domy) je pod plánem města. Vyber rok, otevři rejstřík a klikni na číslo stavby. Najdeš tu i oba výskyty čísla 31. Tajná sídla a místa spojená se zápletkami neprozrazujeme.

- [Lordův palác](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m4) a [Sloní věž](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m14) leží na vnitřní straně oblouku Zlaté promenády.
- [Na Riodenově mostě](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m195) zvedni z pevného pole mostu obě poloviny vozovky klávesou **X**. Klávesou **R** přejdeš k dalšímu mostu. U tří hlavních říčních bran zavře **N** průjezd i vodní cestu.
- [Na severu Východní čtvrti](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m210) projdi mezi bílými zdmi do dvora, ke studni a do otevřené studovny. Klávesa **8** tě provede místy v diaspoře. Klávesa **O** vede k opevnění a západní kolonii.

- [Vejdi do penzionu U Modrého stínu](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m224). Vlevo od recepce vede 26 schodů do patra. Pokojem se dostaneš na balkon nad vstupem. Z druhého konce čtvrti se dá vstoupit do [strážnice u řeky](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m229).
- [Pohled od severu](https://richtrad.github.io/asterion-albireo-3d/#veduta) zachycuje Albireo bez dodatečných osad. Z jednotlivých míst na panoramatu lze vstoupit do procházky v roce 845.

- [Od chrámu na západ](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#zapad) je to pěšky 520 metrů. Klávesou **7** zastavíš na místě. [U zdi](https://richtrad.github.io/asterion-albireo-3d/prochazka.html#m239) zkus klávesu **Y**. Oba stavy si můžeš porovnat i [na jednom obrázku](https://richtrad.github.io/asterion-albireo-3d/#zapad).

| Klávesa | Činnost |
|---|---|
| W A S D, šipky, Shift | Pohyb a zrychlení |
| Tažení myší, Q a E | Rozhlížení při chůzi |
| F | Změna mezi pohledem z výšky a chůzí |
| M | Plán města s možností přemístění |
| T, G | Prohlídka promenády nebo cesta z přístavu na Velkou tržnici |
| J, U, C, B, V | Zlatá, Malá, Vnitřní, Přístavní a Východní čtvrť |
| 7, 0 | Cesta k západní zdi, samostatné zastávky u hřbitova |
| 9 | Od severní brány k penzionu a strážnici |
| K, H | Kvalita zobrazení a skrytí ovládání |

## Model a zdrojové soubory

V [Releases](https://github.com/richtrad/asterion-albireo-3d/releases) jsou editovatelná scéna pro Blender 4.5 LTS, samostatná HTML procházka a seznam kontrolních součtů SHA-256. Prohlížeč potřebuje WebGL 2 a podporu rozbalení dat gzip. Zkoušeno v desktopovém Edge. Na slabších zařízeních se hodí začít v [galerii](https://richtrad.github.io/asterion-albireo-3d/#galerie), která nenačítá model.

Vlastní webová geometrie je zde v adresáři [model](model/). Soubor [index.json](model/index.json) popisuje pořadí částí, délky, pozice v paměti a kontrolní součty. Po rozbalení gzip se díly skládají do jednoho pole. Položka `layout` odkazuje na samostatně zabalený JSON s instancemi, polohami, geometrií pro tři úrovně detailu, polygony překážek a zastávkami. [Prohlížeč modelu](zdroj/prochazka.js) používá [Three.js r149 a OrbitControls](zdroj/LICENCE-Three.txt). Veřejná stránka načítá jejich spojenou podobu v souboru `model/mesto.js`.

Staženou samostatnou procházku lze otevřít dvojklikem. Pro práci s tímto repozitářem spusť z jeho kořene místní HTTP server, například `python -m http.server 8000 --bind 127.0.0.1`, a otevři [místní stránku](http://127.0.0.1:8000/). Pro přímý odkaz na zastávku použij `prochazka.html#m210`. Přímý odkaz na starší dobu má tvar `prochazka.html?rok=845#m4`. Pro nadhled použij `prochazka.html?nadhled=1#m210`.

## Míra jistoty

[Poznámky k pramenům](PRAMENY.md) rozlišují údaje z modulů, převody mapy a pracovní rekonstrukce. Původní mapy, texty knih, skeny a ilustrace nejsou součástí tohoto vydání. Navigační plán vznikl vykreslením dat modelu. Snímky jsou pohledy kamer v Blenderu. Prohlížeč používá úspornější materiály a jiný výpočet světla.

Asterion, jeho názvy a podklady patří jejich autorům a držitelům práv. Zveřejnění slouží k prohlížení a porovnání rekonstrukce. Licenční podmínky knihovny Three.js jsou přiložené samostatně.
