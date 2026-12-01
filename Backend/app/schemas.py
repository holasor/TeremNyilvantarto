from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict

class FelhasznaloBase(BaseModel):
    nev: str
    email: EmailStr
    szerepkor: str
    is_mesterkulcs: bool = False

class FelhasznaloCreate(FelhasznaloBase):
    password: str

class FelhasznaloAdminCreate(BaseModel):
    nev: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr = Field(..., alias="username")
    password: str

class FelhasznaloResponse(FelhasznaloBase):
    id: int

    class Config:
        from_attributes = True

class FelhasznaloKonyvtarResponse(BaseModel):
    id: int
    nev: str

    class Config:
        from_attributes = True

class TeremBase(BaseModel):
    id: str
    teremszam: str
    ferohely: int
    epulet: str
    felszereles: str = ""

class TeremCreate(TeremBase):
    pass

class TeremUpdate(BaseModel):
    teremszam: str
    ferohely: int
    epulet: str
    felszereles: str = ""

class TeremResponse(TeremBase):
    class Config:
        from_attributes = True

class KulcsBase(BaseModel):
    teremid: str
    statusz: str

class KulcsCreate(BaseModel):
    teremid: str

class KulcsResponse(KulcsBase):
    id: int

    class Config:
        from_attributes = True

class FoglalasBase(BaseModel):
    felhasznaloid: int
    teremid: str
    kezdet: datetime
    veg: datetime
    specialis_igeny: str = ""

class FoglalasCreate(FoglalasBase):
    pass

class FoglalasResponse(FoglalasBase):
    id: int
    statusz: str = "aktiv"

    class Config:
        from_attributes = True

class PaginatedFoglalasResponse(BaseModel):
    items: list[FoglalasResponse]
    page: int
    limit: int
    total: int
    pages: int

class KulcsMozgasBase(BaseModel):
    kulcsid: int
    felhasznaloid: int

class KulcsMozgasCreate(KulcsMozgasBase):
    kiadasideje: datetime
    visszaveteli_hatarido: Optional[datetime] = None
    foglalasid: Optional[int] = None

class KulcsMozgasResponse(KulcsMozgasBase):
    id: int
    kiadasideje: datetime
    visszaveteli_hatarido: Optional[datetime] = None
    visszavetelideje: Optional[datetime] = None
    foglalasid: Optional[int] = None
    visszaadva: bool

    class Config:
        from_attributes = True

class HibajegyBase(BaseModel):
    felhasznaloid: int
    teremid: str
    leiras: str
    statusz: str

class HibajegyCreate(BaseModel):
    teremid: str
    leiras: str


class HibajegyResponse(BaseModel):
    id: int
    felhasznaloid: int
    teremid: str
    leiras: str
    statusz: str

    model_config = ConfigDict(from_attributes=True)

class AuditLogBase(BaseModel):
    felhasznaloid: int
    muvelet: str

class AuditLogCreate(AuditLogBase):
    idobelyeg: datetime

class AuditLogResponse(AuditLogBase):
    id: int
    idobelyeg: datetime

    class Config:
        from_attributes = True

class KarbantartasiIdosavBase(BaseModel):
    teremid: str
    kezdet: datetime
    veg: datetime
    leiras: str

class KarbantartasiIdosavCreate(KarbantartasiIdosavBase):
    pass

class KarbantartasiIdosavResponse(KarbantartasiIdosavBase):
    id: int

    class Config:
        from_attributes = True

class MesterkulcsJogosultsagBase(BaseModel):
    felhasznaloid: int

class MesterkulcsJogosultsagCreate(MesterkulcsJogosultsagBase):
    pass

class MesterkulcsJogosultsagResponse(MesterkulcsJogosultsagBase):
    id: int
    lejarat: datetime

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: FelhasznaloResponse