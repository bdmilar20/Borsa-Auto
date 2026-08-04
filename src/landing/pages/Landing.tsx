import SiteHeader from "../components/SiteHeader";
import Hero from "../components/Hero";
import MarqueTicker from "../components/MarqueTicker";
import Problem from "../components/Problem";
import Product from "../components/Product";
import Thesis from "../components/Thesis";
import Access from "../components/Access";
import SiteFooter from "../components/SiteFooter";

const Landing = () => (
  <div className="min-h-screen bg-background">
    <SiteHeader />
    <main>
      <Hero />
      <MarqueTicker />
      <Problem />
      <Product />
      <Thesis />
      <Access />
    </main>
    <SiteFooter />
  </div>
);

export default Landing;
