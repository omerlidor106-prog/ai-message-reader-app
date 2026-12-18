// Numeric encode/decode between the text layer (HebrewItem / normalized
// chars) and the model's integer vocabularies, per SPEC.inventories.
import { SPEC } from "./spec.gen.js";
/**
 * Builds an encode map by iterating a decode array in order and letting
 * later duplicates overwrite earlier ones. This mirrors v1's
 * dict-overwrite CharacterTable and, for the v1 niqqud table, reproduces
 * the historic patah->15 encode_override for free (patah decodes from
 * index 9 but always encodes to 15, since 15 is written last).
 */
function buildEncodeMap(decode) {
    const map = new Map();
    decode.forEach((c, i) => map.set(c, i));
    return map;
}
function encodeOne(map, c, kind) {
    const id = map.get(c);
    if (id === undefined) {
        throw new Error(`unknown ${kind} character: ${JSON.stringify(c)} (U+${(c.codePointAt(0) ?? 0).toString(16)})`);
    }
    return id;
}
export class Inventory {
    name;
    letters;
    niqqud;
    dagesh;
    sin;
    lettersEncode;
    niqqudEncode;
    dageshEncode;
    sinEncode;
    constructor(name) {
        const inv = SPEC.inventories[name];
        this.name = name;
        this.letters = inv.letters;
        this.niqqud = inv.niqqud.decode;
        this.dagesh = inv.dagesh.decode;
        this.sin = inv.sin.decode;
        this.lettersEncode = buildEncodeMap(this.letters);
        this.niqqudEncode = buildEncodeMap(this.niqqud);
        this.dageshEncode = buildEncodeMap(this.dagesh);
        this.sinEncode = buildEncodeMap(this.sin);
    }
    encodeLetters(normalized) {
        return [...normalized].map((c) => encodeOne(this.lettersEncode, c, "letter"));
    }
    encodeItems(items) {
        return {
            letters: items.map((it) => encodeOne(this.lettersEncode, it.normalized, "letter")),
            niqqud: items.map((it) => encodeOne(this.niqqudEncode, it.niqqud, "niqqud")),
            dagesh: items.map((it) => encodeOne(this.dageshEncode, it.dagesh, "dagesh")),
            sin: items.map((it) => encodeOne(this.sinEncode, it.sin, "sin")),
        };
    }
    decodeNiqqud(i) {
        return this.niqqud[i];
    }
    decodeDagesh(i) {
        return this.dagesh[i];
    }
    decodeSin(i) {
        return this.sin[i];
    }
}
//# sourceMappingURL=encode.js.map