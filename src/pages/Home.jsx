import HeroSlider from '../components/HeroSlider.jsx';
import ProductCarousel from '../components/ProductCarousel.jsx'; 
import PlantersSection from '../components/PlantersSection.jsx';
import FertilizersSection from '../components/FertilizersSection.jsx';

export default function Home({ ready }) {
  return (
    <main>
      <HeroSlider ready={ready} />
      <ProductCarousel /> 
      <PlantersSection />
      <FertilizersSection />
    </main>
  );
}