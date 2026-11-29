"""Gera o pacote de recursos X-Ray para Minecraft Bedrock (.mcpack).
Uso: python3 build.py  ->  cria XRay-Bedrock.mcpack nesta pasta."""
import json, os, random, shutil, uuid, zipfile
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "pack")
BLK = os.path.join(OUT, "textures", "blocks")

# UUIDs fixos: atualizações substituem o pacote em vez de duplicar
HEADER_UUID = "6f1c2a4e-8d3b-4f7a-9c21-3e5b7a9d0f11"
MODULE_UUID = "a2d4e6f8-1b3c-4d5e-8f70-9a1b2c3d4e5f"

# Blocos "de enchimento" que ficam invisíveis
TRANSPARENT = [
    "stone", "cobblestone", "mossy_cobblestone", "stone_andesite", "stone_diorite",
    "stone_granite", "dirt", "coarse_dirt", "gravel", "sand", "red_sand", "clay",
    "grass_side_carried", "grass_carried", "grass_top", "grass_side", "dirt_podzol_side",
    "tuff", "calcite", "dripstone_block", "moss_block", "smooth_basalt",
    "sandstone_normal", "sandstone_top", "sandstone_bottom",
    "red_sandstone_normal", "red_sandstone_top", "red_sandstone_bottom",
    "netherrack", "basalt_side", "basalt_top", "blackstone", "blackstone_top",
    "soul_sand", "soul_soil", "end_stone", "bedrock",
    "deepslate/deepslate", "deepslate/deepslate_top", "deepslate/cobbled_deepslate",
]
TGA_TOO = ["grass_side", "grass_top"]  # o Bedrock usa .tga para estes

# Minérios: (arquivo, cor principal)
ORES = {
    "coal_ore": (40, 40, 40), "iron_ore": (230, 170, 120), "copper_ore": (230, 110, 60),
    "gold_ore": (255, 215, 0), "redstone_ore": (255, 0, 0), "lit_redstone_ore": (255, 60, 60),
    "lapis_ore": (30, 80, 255), "diamond_ore": (0, 255, 255), "emerald_ore": (0, 230, 80),
    "quartz_ore": (255, 255, 255), "nether_gold_ore": (255, 200, 0),
    "ancient_debris_side": (170, 60, 255), "ancient_debris_top": (170, 60, 255),
}
DEEPSLATE_ORES = ["coal", "iron", "copper", "gold", "redstone", "lapis", "diamond", "emerald"]


def ore_texture(color, seed):
    """Textura própria: borda grossa brilhante + manchas, visível de longe."""
    rnd = random.Random(seed)
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=color + (255,), width=2)
    dark = tuple(max(0, c - 70) for c in color) + (255,)
    light = tuple(min(255, c + 60) for c in color) + (255,)
    d.rectangle([2, 2, 13, 13], fill=dark)
    for _ in range(7):
        x, y = rnd.randint(3, 11), rnd.randint(3, 11)
        d.rectangle([x, y, x + 1, y + 1], fill=light)
    return img


def save(img, rel):
    path = os.path.join(BLK, rel + ".png")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(BLK)

    clear = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for name in TRANSPARENT:
        save(clear, name)
    for name in TGA_TOO:
        clear.save(os.path.join(BLK, name + ".tga"))

    for i, (name, color) in enumerate(ORES.items()):
        save(ore_texture(color, i), name)
    for i, ore in enumerate(DEEPSLATE_ORES):
        save(ore_texture(ORES[ore + "_ore"], 100 + i), f"deepslate/deepslate_{ore}_ore")

    # Ícone do pacote
    icon = Image.new("RGBA", (128, 128), (10, 10, 20, 255))
    d = ImageDraw.Draw(icon)
    for i, c in enumerate([(0, 255, 255), (255, 215, 0), (255, 0, 0), (0, 230, 80)]):
        x, y = 16 + (i % 2) * 52, 16 + (i // 2) * 52
        d.rectangle([x, y, x + 44, y + 44], outline=c, width=6)
    d.text((44, 112), "X-RAY", fill=(255, 255, 255))
    icon.save(os.path.join(OUT, "pack_icon.png"))

    manifest = {
        "format_version": 2,
        "header": {
            "name": "§bX-Ray §fBedrock",
            "description": "Pedra, terra e afins invisíveis; minérios destacados.",
            "uuid": HEADER_UUID, "version": [1, 0, 2], "min_engine_version": [1, 20, 0],
        },
        "modules": [{"type": "resources", "uuid": MODULE_UUID, "version": [1, 0, 2]}],
    }
    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    # Mapeia cada textura para seu arquivo (sem isso o jogo ignora os PNGs)
    keys = {}
    for root, _, files in os.walk(BLK):
        for fn in files:
            if fn.endswith(".png"):
                rel = os.path.relpath(os.path.join(root, fn), BLK)[:-4].replace(os.sep, "/")
                keys[os.path.basename(rel)] = {"textures": "textures/blocks/" + rel}
    terrain = {"resource_pack_name": "xray", "texture_name": "atlas.terrain",
               "padding": 8, "num_mip_levels": 0, "texture_data": keys}
    with open(os.path.join(OUT, "textures", "terrain_texture.json"), "w") as f:
        json.dump(terrain, f, indent=2)

    # Blocos invisíveis usam render "blend" (transparência real, sem preto)
    blocks = {"format_version": "1.16.100"}
    for name in TRANSPARENT:
        base = os.path.basename(name)
        blocks[base] = {"sound": "stone", "textures": base, "render_method": "blend"}
    with open(os.path.join(OUT, "blocks.json"), "w") as f:
        json.dump(blocks, f, indent=2)

    target = os.path.join(HERE, "XRay-Bedrock.mcpack")
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(OUT):
            for fn in files:
                full = os.path.join(root, fn)
                z.write(full, os.path.relpath(full, OUT))
    print("OK ->", target)


if __name__ == "__main__":
    main()
