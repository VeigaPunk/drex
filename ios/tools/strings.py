#!/usr/bin/env python3
"""Writes the app's texts from the Android app's string resources, so both say the same in both languages.

Usage: tools/strings.py [--check]   (--check only compares, for CI)

What the iPhone does differently has its own words in OWN below.
"""
import pathlib, re, sys
import xml.etree.ElementTree as ET

HERE = pathlib.Path(__file__).resolve().parent.parent
RES = HERE.parent / "android/app/src/main/res"

OWN = {
    "en": {
        "settings_token_stored": "Kept in this iPhone's Keychain",
        "onboarding_owner_token_help": "Starts with drx_owner_. Kept in this iPhone's Keychain.",
        "reveal_owner_warning": "This phone keeps the owner token in its Keychain. Copy it somewhere safe too: it is the only key to this history and it is shown only now.",
        "unconfirmed_how_body": "In your bank app, open this Pix and save or copy its receipt. Then add it here with Add receipt in History. Once it is saved, the movement is confirmed automatically when the account, direction, amount and day match. If the bank booked it on another day, use Link to an entry.",
        "connector_receipt_body": "Add the receipt (comprovante) of each Pix from your bank app: paste its text, or choose the PDF or screenshot. This phone reads it and sends only its text to your server. Nothing runs in the background.",
        "connector_of_body": "Send the transactions response of the Open Finance Accounts API from an aggregator or a consented app. It reports movements without their Pix id: they wait as unconfirmed until you add the receipt of each one, which completes them.",
        "reveal_feed_receipt": "Nothing to set up. In your bank app, save or copy the receipt of a Pix; then tap Add receipt in History and choose this account the first time.",
        "link_none": "No history entry of this account has the same direction and amount. Add the receipt of this Pix first.",
        "remove_body": "Use this only for an entry a faulty source wrote. The entry is taken out of the history; it is not changed, and this cannot be undone. The same Pix can be added again afterwards, for example from its receipt.",
        "share_received": "Receipt",
        "share_nothing": "There is no text, picture or PDF to read. Copy the receipt in your bank app first.",
        "share_read_failed": "The file could not be read.",
        "share_too_large": "The file is too large to be a receipt.",
        "share_not_signed_in": "Connect to a server or open the sample data first, then add the receipt again.",
        "add_intro": "Take the receipt from your bank app. This phone reads it; only its text goes to your server.",
        "add_paste": "Paste a copied receipt",
        "add_photo": "Choose a screenshot",
        "add_file": "Choose a PDF or picture file",
        "add_hint": "In the share menu of a PDF or a picture file, this app also appears under Open in.",
    },
    "pt-BR": {
        "settings_token_stored": "Guardado nas Chaves deste iPhone",
        "onboarding_owner_token_help": "Começa com drx_owner_. Guardado nas Chaves deste iPhone.",
        "reveal_owner_warning": "Este celular guarda o token de titular nas Chaves. Copie também para um lugar seguro: ele é a única chave deste histórico e aparece só agora.",
        "unconfirmed_how_body": "No app do banco, abra este Pix e salve ou copie o comprovante. Depois inclua-o aqui em Adicionar comprovante, no Histórico. Ao salvar, a movimentação é confirmada sozinha quando conta, sentido, valor e dia coincidem. Se o banco lançou em outro dia, use Vincular a um lançamento.",
        "connector_receipt_body": "Adicione o comprovante de cada Pix do app do banco: cole o texto ou escolha o PDF ou a captura de tela. Este celular lê o comprovante e envia só o texto ao seu servidor. Nada roda em segundo plano.",
        "connector_of_body": "Envie a resposta de transações da API de Contas do Open Finance, vinda de um agregador ou app com consentimento. Ela informa as movimentações sem o id do Pix: elas ficam sem confirmação até você adicionar o comprovante de cada uma, que as completa.",
        "reveal_feed_receipt": "Nada a configurar. No app do banco, salve ou copie o comprovante de um Pix; depois toque em Adicionar comprovante, no Histórico, e na primeira vez escolha esta conta.",
        "link_none": "Nenhum lançamento desta conta tem o mesmo sentido e valor. Adicione primeiro o comprovante deste Pix.",
        "remove_body": "Use só para um lançamento que uma fonte com defeito gravou. Ele sai do histórico; não é alterado, e isto não pode ser desfeito. O mesmo Pix pode ser incluído de novo depois, por exemplo pelo comprovante.",
        "share_received": "Comprovante",
        "share_nothing": "Não há texto, imagem ou PDF para ler. Copie antes o comprovante no app do banco.",
        "share_read_failed": "Não foi possível ler o arquivo.",
        "share_too_large": "O arquivo é grande demais para ser um comprovante.",
        "share_not_signed_in": "Conecte a um servidor ou abra os dados de exemplo primeiro, depois adicione o comprovante de novo.",
        "add_intro": "Pegue o comprovante no app do banco. Este celular o lê; só o texto vai para o seu servidor.",
        "add_paste": "Colar um comprovante copiado",
        "add_photo": "Escolher uma captura de tela",
        "add_file": "Escolher um arquivo PDF ou imagem",
        "add_hint": "No menu de compartilhar de um PDF ou arquivo de imagem, este app também aparece em Abrir em.",
    },
}
# Only for Android.
SKIP = {"share_target_label", "onboarding_server_help_debug", "share_open_app"}


def text(value):
    """An Android resource's text as a .strings value: its escapes undone, its %1$s as %1$@ and %1$d as %1$lld."""
    value = re.sub(r"\s+", " ", value or "").strip().strip('"')
    value = re.sub(r"\\(.)", lambda m: {"n": "\n"}.get(m[1], m[1]), value)
    value = re.sub(r"%(\d+)\$s", r"%\1$@", value)
    return re.sub(r"%(\d+)\$d", r"%\1$lld", value)


def table(folder, lang):
    out = {}
    for el in ET.parse(RES / folder / "strings.xml").getroot():
        if el.tag == "string":
            out[el.get("name")] = text("".join(el.itertext()))
        elif el.tag == "plurals":
            for item in el:
                out[f"{el.get('name')}_{item.get('quantity')}"] = text("".join(item.itertext()))
    return {k: v for k, v in {**out, **OWN[lang]}.items() if k not in SKIP}


def main():
    en = table("values", "en")
    pt = {**{k: v for k, v in en.items() if k == "app_name"}, **table("values-pt-rBR", "pt-BR")}
    if set(en) - set(pt) or any(re.findall(r"%\d", en[k]) and sorted(re.findall(r"%\S+?(?:@|lld)", en[k])) != sorted(re.findall(r"%\S+?(?:@|lld)", pt[k])) for k in en):
        sys.exit("error: the two languages do not match: " + ", ".join(sorted(set(en) - set(pt))))
    stale = []
    for lang, words in (("en", en), ("pt-BR", pt)):
        quote = lambda s: s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")
        made = "/* Written by tools/strings.py. */\n" + "".join(f'"{k}" = "{quote(v)}";\n' for k, v in sorted(words.items()))
        path = HERE / f"App/Resources/{lang}.lproj/Localizable.strings"
        if not path.exists() or path.read_text(encoding="utf-8") != made:
            stale.append(str(path))
            if "--check" not in sys.argv:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(made, encoding="utf-8")
    if stale and "--check" in sys.argv:
        sys.exit("error: run tools/strings.py, these are out of date: " + ", ".join(stale))
    used = set(re.findall(r'\b(?:S|N)\("([a-z0-9_]+)"', "".join(p.read_text(encoding="utf-8") for p in (HERE / "App/Sources").glob("*.swift"))))
    plain = {re.sub("_(one|other)$", "", k) for k in en} | set(en)
    # A name that ends in _ is put together from a value; its beginning has to exist.
    lost = sorted(k for k in used if k not in plain and not (k.endswith("_") and any(p.startswith(k) for p in plain)))
    if lost:
        sys.exit("error: texts that do not exist: " + ", ".join(lost))
    print(f"{len(en)} texts in 2 languages")


main()
