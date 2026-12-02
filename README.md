# TeremNyilvantarto

Egyetemi Kulcs- és Teremnyilvántartó Rendszer a Projektlabor tárgyhoz.

 Komponens       Technológia       
 
 Architektúra    Webes kliens-szerver: A rendszer webes kliens-szerver architektúrát használ. A felhasználói felület böngészőből érhető el, így nincs szükség külön kliensprogram telepítésére, a rendszer pedig központi adatbázissal működik.  
 
 Frontend        React     
 
 Backend         Python: Egyszerű és könnyen fejleszthető.
 
 Backend API     REST API                   
 
 Autentikáció    JWT                      
 
 Adatbázis       Microsoft SQL Server (MSSQL) 
 
 Verziókezelés   Git                          
 
 CI/CD           GitHub Actions               
 
 Konténerizáció  Docker         

 Plusz funkció: Értesítő rendszer. A tanár és a portás kap egy értesítést, nemsokból az óra vége előtt, hogy a kulcsot vissza kell vinni

 Docker futtatása a *docker compose up --build* parancsal lehetséges a program főkönyvtárából.

 Sikeres foglalás után a rendszer emailben visszaigazolja a foglalást, és megadja annak érvényességi végét. A levélküldéshez a főkönyvtárban lévő `.env` fájlban kell beállítani az SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD és SMTP_FROM_EMAIL változókat. Alapértelmezésben a rendszer STARTTLS-t használ; implicit TLS-hez az SMTP_USE_SSL=true érték állítható be.

 Admin felhasználó létrehozásához egy bejelentkezett Admin a `POST /felhasznalok/admin` végpontot használhatja, a `nev`, `email` és `password` mezőkkel. A nyilvános regisztráció továbbra is csak Oktató fiókot hoz létre.

 A mesterkulcs-jogosultság kiadása legfeljebb 24 órára szól. Aktív jogosultság nem hosszabbítható meg; lejárata után az Admin újra rögzítheti.

 A foglalások listája lapozható: `GET /foglalasok?page=1&limit=20`. A válasz az `items`, `page`, `limit`, `total` és `pages` mezőket tartalmazza; a `limit` legfeljebb 100 lehet.

  A Kulcskezelés oldalon Admin vagy Portás a terem kulcsát foglaláshoz kapcsolva vagy kézzel megadott időszakra rögzítheti. Foglalás választásakor a terem, a foglaló és az időszak automatikusan a foglalásból származik. A kézi időszak nem fedhet át aktív foglalással az adott teremben. A későbbi kezdésű kiadás addig foglaltnak számít; a visszahozatali határidő lejárta után késedelmes, és a kulcs csak tényleges visszavételkor válik elérhetővé.

 Portok:
    Backend:8000
    Frontend:5173
    Database:1433


Teszt felhasználók:

        Név: "Oktató"
        Email: "oktato@test.com"
        Jelszó: "Teszt123"
        Szerepkör: "Oktató"

        Név: "Portás"
        Email: "portas@test.com"
        Jelszó: "Teszt1234"
        Szerepkör: "Portás"

        "nev": "Admin"
        Email: "admin@test.com"
        Jelszó: "Teszt123"
        Szerepkör: "Admin"

        Név "Üzemeltetési Igazgató"
        Email: "igazgato@test.com"
        Jelszó: "Teszt123"
        Szerepkör: "Igazgató"
