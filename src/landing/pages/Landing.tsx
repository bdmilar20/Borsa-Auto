import SiteHeader from "../components/SiteHeader";
import Hero from "../components/Hero";
import MarqueTicker from "../components/MarqueTicker";
import Product from "../components/Product";
import Audiences from "../components/Audiences";
import Access from "../components/Access";
import SiteFooter from "../components/SiteFooter";

const Landing = () => (
  <div className="min-h-screen bg-background">
    <SiteHeader />
    <main>
      <Hero />
      <MarqueTicker />
      <Product />
      <Audiences />
      <Access />
    </main>
    <SiteFooter />
  </div>
);

export default Landing;
