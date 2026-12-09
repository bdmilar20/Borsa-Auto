import SiteHeader from "../components/SiteHeader";
import Hero from "../components/Hero";
import Product from "../components/Product";
import HowItWorks from "../components/HowItWorks";
import Coverage from "../components/Coverage";
import ClosingCta from "../components/ClosingCta";
import SiteFooter from "../components/SiteFooter";

const Landing = () => (
  <div className="min-h-screen bg-background">
    <SiteHeader />
    <main>
      <Hero />
      <Product />
      <HowItWorks />
      <Coverage />
      <ClosingCta />
    </main>
    <SiteFooter />
  </div>
);

export default Landing;
