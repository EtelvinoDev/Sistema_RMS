export default function Status({ valor }) {
  return <span className={`status ${valor.replace(" ", "-")}`}>{valor}</span>;
}
