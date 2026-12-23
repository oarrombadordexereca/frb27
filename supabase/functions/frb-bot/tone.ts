// Tom da mensagem pelas palavras: elogio, crítica ou neutro.
const GOOD = /\b(bom|boa|brab[oa]|melhor|mito|monstro|rapid[oa]|craque|genio|lenda|fera|joga muito|amassa\w*|carrega\w*|voa|voando|insano)\b/;
const BAD = /\b(ruim|lent[oa]|pior|horrivel|pessim[oa]|fraco|fraca|perdid[oa]|bagre|pereba|decepc\w+|lixo|burr[oa]|merda|nao sabe|so erra|flop\w*)\b/;
const NEG = /\b(nao e|nao eh|nunca foi|nem e) (tao |muito |o |a )?(bom|boa|melhor|rapid[oa]|brab[oa])\b/;
export type Tone = 'bom' | 'ruim' | '';
export const tone = (t: string): Tone => NEG.test(t) || BAD.test(t) ? 'ruim' : GOOD.test(t) ? 'bom' : '';
