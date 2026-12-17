import { Plant, Planter, Bottle } from './Art.jsx';

export default function Thumb({ item }) {
  if (item.image) return <img src={item.image} alt={item.name} />;
  if (item.art === 'planter') return <Planter variant={item.variant} color={item.color} />;
  if (item.art === 'bottle') return <Bottle color={item.color} />;
  return <Plant variant={item.variant} color={item.color} />;
}