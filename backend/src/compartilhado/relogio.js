/** Relógio injetável: nos testes é substituído por um relógio controlado. */
export const relogioDoSistema = Object.freeze({ agora: () => new Date() });
