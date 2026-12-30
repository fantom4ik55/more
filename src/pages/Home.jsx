import HeroSlider from '../components/HeroSlider.jsx';
import NewArrivals from '../components/NewArrivals.jsx';
import ProductCarousel from '../components/ProductCarousel.jsx';
import FairBanner from '../components/FairBanner.jsx';
// import Marquee from '../components/Marquee.jsx';
import PlantersSection from '../components/PlantersSection.jsx';
import FertilizersSection from '../components/FertilizersSection.jsx';

export default function Home({ ready }) {
  return (
    <main>
      <HeroSlider ready={ready} />
      <NewArrivals />
      <FairBanner />
      <PlantersSection />
      <ProductCarousel /> 
      {/* <Marquee /> */}
      
      <FertilizersSection />
    </main>
  );
}