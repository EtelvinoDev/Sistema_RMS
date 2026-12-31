const icones = {
  menu: "M3 6h18M3 12h18M3 18h18",
  inicio: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  lista: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  novo: "M12 5v14M5 12h14",
  sair: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  moeda: "M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 3 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3",
  quadro: "M4 4h6v16H4zM14 4h6v10h-6z",
  jornal: "M4 4h13a1 1 0 0 1 1 1v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zM18 8h2a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2M8 8h6M8 12h6M8 16h4",
  assistente: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  pessoas: "M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  funil: "M3 4h18l-7 8v6l-4 2v-8z",
  radar: "M12 12m-1 0a1 1 0 1 0 2 0 1 0 0 1 0-2 0M12 12l5-5M20.5 12a8.5 8.5 0 1 1-8.5-8.5M16.2 12a4.2 4.2 0 1 1-4.2-4.2",
  sino: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0",
  voltar: "M19 12H5M12 19l-7-7 7-7",
  calendario: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  whatsapp: "M7.9 20A9 9 0 1 0 4 16.1L2 22zM17 14.46v1.5a1 1 0 0 1-1.09 1 9.9 9.9 0 0 1-4.32-1.54 9.75 9.75 0 0 1-3-3 9.9 9.9 0 0 1-1.54-4.34A1 1 0 0 1 8.06 7h1.5a1 1 0 0 1 1 .86 6.42 6.42 0 0 0 .35 1.41 1 1 0 0 1-.23 1.06L10.05 10.96a8 8 0 0 0 3 3l.64-.64a1 1 0 0 1 1.06-.23 6.42 6.42 0 0 0 1.41.35A1 1 0 0 1 17 14.46z",
  tarefas: "M18.5 9V5.5A2.5 2.5 0 0 0 16 3H6A2.5 2.5 0 0 0 3.5 5.5v12.2L7 14.5h3.3M8 8h8M8 11h4M17 12.6a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM15 16.8l1.5 1.5 3-3.2",
  escudo: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
};

const preenchidos = {
  usuario: "M12 .5a11.5 11.5 0 1 0 0 23 11.5 11.5 0 0 0 0-23zM12 5.2a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5.3 19.82C6.1 16.3 8.5 14.2 12 14.2s5.9 2.1 6.7 5.62A10.3 10.3 0 0 1 5.3 19.82z",
};

export default function Icone({ nome }) {
  const preenchido = preenchidos[nome];
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill={preenchido ? "currentColor" : "none"} stroke={preenchido ? "none" : "currentColor"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={preenchido ?? icones[nome]} fillRule="evenodd" />
    </svg>
  );
}
