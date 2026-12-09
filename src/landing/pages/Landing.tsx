import SiteHeader from "../components/SiteHeader";
import Hero from "../components/Hero";
import MarqueTicker from "../components/MarqueTicker";
import Product from "../components/Product";
import Audiences from "../components/Audiences";
import IndexPreview from "../components/IndexPreview";
import GetStarted from "../components/GetStarted";
import SiteFooter from "../components/SiteFooter";

const Landing = () => (
  <div className="min-h-screen bg-background">
    <SiteHeader />
    <main>
      <Hero />
      <MarqueTicker />
      <IndexPreview />
      <Product />
      <Audiences />
      <GetStarted />
    </main>
    <SiteFooter />
  </div>
);

export default Landing;
