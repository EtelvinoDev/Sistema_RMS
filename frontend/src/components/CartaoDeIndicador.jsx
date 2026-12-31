export default function CartaoDeIndicador({ rotulo, valor, tom }) {
  return (
    <div className="indicador">
      <span>{rotulo}</span>
      <strong className={tom}>{valor}</strong>
    </div>
  );
}
