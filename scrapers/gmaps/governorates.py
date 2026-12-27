"""All 27 Egypt Governorates coordinates and bounding boxes (ported from ext_google_map)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Governorate:
    name_en: str
    name_ar: str
    lat: float
    lon: float
    bbox: tuple[float, float, float, float]  # (south, west, north, east)


GOV_PREFIX_AR = "محافظة"

EGYPT_GOVERNORATES: dict[str, Governorate] = {
    "Cairo": Governorate("Cairo", "القاهرة", 30.0444, 31.2357, (29.75, 31.15, 30.20, 31.95)),
    "Giza": Governorate("Giza", "الجيزة", 30.0131, 31.2089, (28.00, 28.50, 30.25, 31.40)),
    "Alexandria": Governorate("Alexandria", "الإسكندرية", 31.2001, 29.9187, (30.80, 29.35, 31.35, 30.10)),
    "Dakahlia": Governorate("Dakahlia", "الدقهلية", 31.0409, 31.3785, (30.70, 31.15, 31.55, 32.10)),
    "Sharqia": Governorate("Sharqia", "الشرقية", 30.5877, 31.5020, (30.25, 31.30, 31.10, 32.25)),
    "Qalyubia": Governorate("Qalyubia", "القليوبية", 30.4660, 31.1853, (30.05, 31.00, 30.65, 31.55)),
    "Gharbia": Governorate("Gharbia", "الغربية", 30.7865, 31.0004, (30.55, 30.70, 31.15, 31.30)),
    "Monufia": Governorate("Monufia", "المنوفية", 30.5599, 31.0118, (30.20, 30.40, 30.80, 31.30)),
    "Beheira": Governorate("Beheira", "البحيرة", 31.0409, 30.4700, (30.00, 29.80, 31.55, 30.95)),
    "Kafr El Sheikh": Governorate("Kafr El Sheikh", "كفر الشيخ", 31.1107, 30.9388, (30.90, 30.40, 31.65, 31.35)),
    "Damietta": Governorate("Damietta", "دمياط", 31.4175, 31.8144, (31.15, 31.55, 31.55, 32.05)),
    "Port Said": Governorate("Port Said", "بورسعيد", 31.2653, 32.3019, (30.95, 32.05, 31.35, 32.60)),
    "Ismailia": Governorate("Ismailia", "الإسماعيلية", 30.5965, 32.2715, (30.20, 31.70, 30.95, 32.75)),
    "Suez": Governorate("Suez", "السويس", 29.9668, 32.5498, (29.40, 32.10, 30.40, 32.80)),
    "Faiyum": Governorate("Faiyum", "الفيوم", 29.3084, 30.8428, (29.00, 30.30, 29.70, 31.20)),
    "Beni Suef": Governorate("Beni Suef", "بني سويف", 29.0661, 31.0994, (28.70, 30.60, 29.40, 31.40)),
    "Minya": Governorate("Minya", "المنيا", 28.0871, 30.7618, (27.60, 30.40, 28.75, 31.20)),
    "Asyut": Governorate("Asyut", "أسيوط", 27.1783, 31.1859, (26.80, 30.70, 27.70, 31.70)),
    "Sohag": Governorate("Sohag", "سوهاج", 26.5570, 31.6948, (26.10, 31.30, 27.00, 32.20)),
    "Qena": Governorate("Qena", "قنا", 26.1551, 32.7160, (25.80, 32.15, 26.40, 33.00)),
    "Luxor": Governorate("Luxor", "الأقصر", 25.6872, 32.6396, (25.10, 32.40, 25.90, 32.90)),
    "Aswan": Governorate("Aswan", "أسوان", 24.0889, 32.8998, (22.00, 31.30, 25.20, 33.20)),
    "Red Sea": Governorate("Red Sea", "البحر الأحمر", 27.2579, 33.8116, (22.00, 32.60, 29.00, 36.90)),
    "New Valley": Governorate("New Valley", "الوادي الجديد", 25.4514, 30.5472, (22.00, 25.00, 27.60, 31.00)),
    "Matrouh": Governorate("Matrouh", "مطروح", 31.3543, 27.2373, (29.00, 24.70, 31.70, 29.40)),
    "North Sinai": Governorate("North Sinai", "شمال سيناء", 31.1316, 33.7984, (29.60, 32.60, 31.35, 34.90)),
    "South Sinai": Governorate("South Sinai", "جنوب سيناء", 27.9158, 34.3299, (27.70, 32.60, 29.90, 34.95)),
}


def find_governorate(query: str) -> Governorate | None:
    """Match an English or Arabic governorate name appearing in `query`."""
    lower = query.lower()
    for gov in EGYPT_GOVERNORATES.values():
        if gov.name_en.lower() in lower or gov.name_ar in query:
            return gov
    return None
