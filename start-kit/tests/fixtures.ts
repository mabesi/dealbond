/** Shared Playwright test fixture values for the DealBond UI tests. */

export const HASH = (char: string) => char.repeat(64);
export const STORE = 'GA2N2U6BY466RLFXAAWD7QJY2P2VCE7YQC335UXLVEYHFIYN6PVRWBAY';
export const BUYER = 'GBMZ6E3HUCD5UHOPYYBXDRUHG3JPCHLVF23ZUNHKB4SM4Q3PXTGY4JH5';

/** Current deployed contract id used by the language and pacing fixtures. */
export const CURRENT_CONTRACT = 'CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC';

/** Older contract id kept for the demo-gating fixture; its assertions do not depend on the id. */
export const LEGACY_CONTRACT = 'CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX';
