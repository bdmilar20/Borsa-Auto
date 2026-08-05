// Generate realistic price history with volatility
function generatePriceHistory(startPrice: number, endPrice: number, months: number, volatility: number = 0.03): number[] {
  const prices: number[] = [];
  const trend = (endPrice - startPrice) / months;
  let price = startPrice;
  for (let i = 0; i < months; i++) {
    price += trend + (Math.random() - 0.5) * startPrice * volatility;
    price = Math.max(price * 0.9, price);
    prices.push(Math.round(price / 100) * 100);
  }
  prices[prices.length - 1] = endPrice;
  return prices;
}

// Generate a "story" price history: flat → boom → correction → stabilize
function generateStoryHistory(basePrice: number, endPrice: number): number[] {
  const prices: number[] = [];
  let p = basePrice;
  // Phase 1: flat 2020 (months 0-12)
  for (let i = 0; i < 12; i++) {
    p += (Math.random() - 0.5) * basePrice * 0.015;
    prices.push(Math.round(p / 100) * 100);
  }
  // Phase 2: boom 2021 (months 12-24), +40%
  const peak = basePrice * 1.4;
  const boomStep = (peak - p) / 12;
  for (let i = 0; i < 12; i++) {
    p += boomStep + (Math.random() - 0.3) * basePrice * 0.02;
    prices.push(Math.round(p / 100) * 100);
  }
  // Phase 3: correction 2022-23 (months 24-42), -15%
  const corrTarget = peak * 0.85;
  const corrStep = (corrTarget - p) / 18;
  for (let i = 0; i < 18; i++) {
    p += corrStep + (Math.random() - 0.5) * basePrice * 0.01;
    prices.push(Math.round(p / 100) * 100);
  }
  // Phase 4: stabilize 2024-now (months 42-60)
  //
  // NOTE: because this walks monotonically to `endPrice`, and `endPrice` is the
  // car's `avgPrice`, every series ends on its own 12-month extreme. That is
  // internally consistent with the change badges but it makes the 52-week range
  // bar pin to one end for every card. Do not "fix" that by adding an overshoot
  // here: the change3mo/6mo/1yr fields are hardcoded per car rather than
  // derived from this array, so an overshoot makes the range bar contradict the
  // badge next to it. The real fix is to derive those fields from the history.
  const stabStep = (endPrice - p) / 18;
  for (let i = 0; i < 18; i++) {
    p += stabStep + (Math.random() - 0.5) * basePrice * 0.008;
    prices.push(Math.round(p / 100) * 100);
  }
  prices[prices.length - 1] = endPrice;
  return prices;
}

function generateMonthLabels(months: number): string[] {
  const labels: string[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    labels.push(d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }));
  }
  return labels;
}

export const monthLabels60 = generateMonthLabels(60);
export const monthLabels24 = generateMonthLabels(24);

export interface Car {
  id: string;
  make: string;
  model: string;
  yearStart: number;
  yearEnd: number;
  avgPrice: number;
  change3mo: number;
  change6mo: number;
  change1yr: number;
  auctionVolume: number;
  priceHistory: number[];
  description?: string;
  similarCars?: string[];
  sentiment?: { label: string; explanation: string };
}

export const cars: Car[] = [
  {
    id: "porsche-911-sc", make: "Porsche", model: "911 SC", yearStart: 1978, yearEnd: 1983,
    avgPrice: 118400, change3mo: 4.2, change6mo: 8.1, change1yr: 14.3, auctionVolume: 87,
    priceHistory: generateStoryHistory(72000, 118400),
    description: "The 911 SC is widely regarded as the most reliable air-cooled 911 ever produced. Strong demand from collectors entering the air-cooled market at a relative value compared to Carrera 3.2 models.",
    similarCars: ["porsche-944-turbo", "bmw-e30-m3", "alfa-romeo-spider"],
    sentiment: { label: "Bullish", explanation: "Supply tightening as matching-numbers examples get absorbed into long-term collections. Buyer demand steady." },
  },
  {
    id: "toyota-land-cruiser-80", make: "Toyota", model: "Land Cruiser 80", yearStart: 1990, yearEnd: 1997,
    avgPrice: 47200, change3mo: 12.1, change6mo: 22.3, change1yr: 38.7, auctionVolume: 134,
    priceHistory: generateStoryHistory(22000, 47200),
    description: "The FZJ80 Land Cruiser is the hottest overlander in the market. Instagram-fueled demand plus genuine off-road capability drives relentless appreciation.",
    similarCars: ["ford-bronco-early", "land-rover-defender-90", "mercedes-w123"],
    sentiment: { label: "Bullish", explanation: "Still trending heavily on social media. Clean examples becoming scarce as rust claims lower-tier inventory." },
  },
  {
    id: "ferrari-308-gts", make: "Ferrari", model: "308 GTS", yearStart: 1975, yearEnd: 1985,
    avgPrice: 84200, change3mo: 5.8, change6mo: 11.1, change1yr: 18.2, auctionVolume: 42,
    priceHistory: generateStoryHistory(48000, 84200),
    description: "The Magnum P.I. car. Entry-level Ferrari that's actually usable. Carbureted models command premiums over fuel-injected versions.",
    similarCars: ["jaguar-e-type", "lancia-delta-integrale", "alfa-romeo-spider"],
    sentiment: { label: "Bullish", explanation: "Emerging as the affordable gateway to vintage Ferrari ownership. Strong floor under carbureted examples." },
  },
  {
    id: "honda-s2000-ap1", make: "Honda", model: "S2000 (AP1)", yearStart: 1999, yearEnd: 2003,
    avgPrice: 28900, change3mo: -1.2, change6mo: -2.4, change1yr: -4.1, auctionVolume: 156,
    priceHistory: generateStoryHistory(32000, 28900),
    description: "Peak Honda engineering — 9,000 RPM screamer. Market has cooled from 2021 highs but floor appears to be forming around $25K for clean examples.",
    similarCars: ["fiat-124-spider", "porsche-944-turbo", "alfa-romeo-spider"],
    sentiment: { label: "Neutral", explanation: "Supply is steady, buyer demand softening slightly. Modified examples dragging averages down." },
  },
  {
    id: "bmw-e30-m3", make: "BMW", model: "E30 M3", yearStart: 1986, yearEnd: 1991,
    avgPrice: 82500, change3mo: 2.1, change6mo: 5.4, change1yr: 9.8, auctionVolume: 38,
    priceHistory: generateStoryHistory(52000, 82500),
    description: "The homologation hero. DTM pedigree and limited production keep this firmly in blue-chip territory. Low-mile examples consistently set new records.",
    similarCars: ["porsche-911-sc", "lancia-delta-integrale", "audi-ur-quattro"],
    sentiment: { label: "Bullish", explanation: "Blue-chip status firmly established. Competition history adds significant premium." },
  },
  {
    id: "alfa-romeo-spider", make: "Alfa Romeo", model: "Spider (Series 3)", yearStart: 1982, yearEnd: 1989,
    avgPrice: 34800, change3mo: 3.4, change6mo: 7.2, change1yr: 12.1, auctionVolume: 67,
    priceHistory: generateStoryHistory(20000, 34800),
    description: "Italian open-top motoring at its most accessible. Graduate movie association helps. Well-maintained examples with Bosch injection preferred.",
    similarCars: ["fiat-124-spider", "ferrari-308-gts", "lancia-delta-integrale"],
    sentiment: { label: "Neutral", explanation: "Steady appreciation but large surviving population caps explosive growth potential." },
  },
  {
    id: "ford-bronco-early", make: "Ford", model: "Bronco (1st Gen)", yearStart: 1966, yearEnd: 1977,
    avgPrice: 142000, change3mo: 1.8, change6mo: 3.2, change1yr: 8.4, auctionVolume: 92,
    priceHistory: generateStoryHistory(95000, 142000),
    description: "The original lifestyle 4x4. Market matured after explosive 2019-2021 growth. Uncut examples with V8s command strongest premiums.",
    similarCars: ["toyota-land-cruiser-80", "land-rover-defender-90", "dodge-challenger-rt"],
    sentiment: { label: "Neutral", explanation: "Growth rate normalizing after 2021 mania. Market digesting large supply of restored examples." },
  },
  {
    id: "mercedes-w123", make: "Mercedes-Benz", model: "W123 300D", yearStart: 1976, yearEnd: 1985,
    avgPrice: 22400, change3mo: 6.2, change6mo: 14.8, change1yr: 22.1, auctionVolume: 78,
    priceHistory: generateStoryHistory(12000, 22400),
    description: "The indestructible diesel. Million-mile capability and understated design attracting a new generation of sustainability-minded collectors.",
    similarCars: ["fiat-124-spider", "alfa-romeo-spider", "porsche-944-turbo"],
    sentiment: { label: "Bullish", explanation: "Strong momentum as younger collectors discover the 'million-mile Mercedes' narrative." },
  },
  {
    id: "porsche-944-turbo", make: "Porsche", model: "944 Turbo", yearStart: 1985, yearEnd: 1991,
    avgPrice: 38900, change3mo: 1.1, change6mo: 2.8, change1yr: 6.2, auctionVolume: 54,
    priceHistory: generateStoryHistory(28000, 38900),
    description: "The transaxle Porsche that's finally getting respect. Turbo S models are the crown jewel — under 1,700 built. Regular Turbos remain accessible.",
    similarCars: ["porsche-911-sc", "bmw-e30-m3", "audi-ur-quattro"],
    sentiment: { label: "Neutral", explanation: "Slow burn appreciation. Timing belt service costs keep casual buyers away, which actually supports values." },
  },
  {
    id: "land-rover-defender-90", make: "Land Rover", model: "Defender 90", yearStart: 1993, yearEnd: 1997,
    avgPrice: 68400, change3mo: -0.8, change6mo: -1.2, change1yr: 2.4, auctionVolume: 45,
    priceHistory: generateStoryHistory(62000, 68400),
    description: "North American spec NAS Defenders are rare (fewer than 500 per year). Restoration market is mature but originality commands increasing premiums.",
    similarCars: ["ford-bronco-early", "toyota-land-cruiser-80", "mercedes-w123"],
    sentiment: { label: "Neutral", explanation: "Niche market with dedicated collector base. Limited NAS production provides natural price floor." },
  },
  {
    id: "jaguar-e-type", make: "Jaguar", model: "E-Type Series I", yearStart: 1961, yearEnd: 1968,
    avgPrice: 185000, change3mo: 0.4, change6mo: 1.1, change1yr: -0.8, auctionVolume: 24,
    priceHistory: generateStoryHistory(192000, 185000),
    description: "Enzo Ferrari called it 'the most beautiful car ever made.' Series I cars are the purest expression. Market peaked in 2014-15 and has been consolidating.",
    similarCars: ["ferrari-308-gts", "dodge-challenger-rt", "audi-ur-quattro"],
    sentiment: { label: "Bearish", explanation: "Generational shift underway. Younger collectors less emotionally connected. Long-term blue-chip but near-term soft." },
  },
  {
    id: "dodge-challenger-rt", make: "Dodge", model: "Challenger R/T", yearStart: 1970, yearEnd: 1974,
    avgPrice: 98700, change3mo: 2.8, change6mo: 5.9, change1yr: 11.2, auctionVolume: 33,
    priceHistory: generateStoryHistory(68000, 98700),
    description: "Peak muscle. E-body Mopars with big-block engines are perennial auction stars. 440 Six Pack and Hemi cars in a league of their own.",
    similarCars: ["ford-bronco-early", "jaguar-e-type", "bmw-e30-m3"],
    sentiment: { label: "Neutral", explanation: "Core muscle car market stable. the American muscle segment is down but Challengers are outperforming." },
  },
  {
    id: "lancia-delta-integrale", make: "Lancia", model: "Delta Integrale", yearStart: 1987, yearEnd: 1993,
    avgPrice: 78200, change3mo: 4.5, change6mo: 9.8, change1yr: 16.4, auctionVolume: 18,
    priceHistory: generateStoryHistory(42000, 78200),
    description: "Rally royalty. 6 consecutive WRC manufacturers' championships. Evo versions are the holy grail. Rust is the #1 enemy — inspection is critical.",
    similarCars: ["audi-ur-quattro", "bmw-e30-m3", "alfa-romeo-spider"],
    sentiment: { label: "Bullish", explanation: "Scarcity-driven appreciation. Good examples rarely come to market. European buyers paying premiums." },
  },
  {
    id: "fiat-124-spider", make: "Fiat", model: "124 Spider", yearStart: 1966, yearEnd: 1985,
    avgPrice: 19800, change3mo: 2.2, change6mo: 4.8, change1yr: 8.9, auctionVolume: 89,
    priceHistory: generateStoryHistory(12000, 19800),
    description: "Pininfarina-designed, twin-cam powered, and still under $20K. The last truly affordable Italian convertible. Parts availability is excellent.",
    similarCars: ["alfa-romeo-spider", "mercedes-w123", "honda-s2000-ap1"],
    sentiment: { label: "Bullish", explanation: "Floor rising as other Italian classics become unaffordable. Great entry-level collector car narrative." },
  },
  {
    id: "audi-ur-quattro", make: "Audi", model: "Ur-Quattro", yearStart: 1980, yearEnd: 1991,
    avgPrice: 62400, change3mo: 3.1, change6mo: 6.7, change1yr: 13.8, auctionVolume: 22,
    priceHistory: generateStoryHistory(38000, 62400),
    description: "The car that invented AWD performance. RADindex darling. Low US production numbers (fewer than 800 imported) ensure scarcity.",
    similarCars: ["lancia-delta-integrale", "bmw-e30-m3", "porsche-944-turbo"],
    sentiment: { label: "Bullish", explanation: "RADindex performance leader. 1980s nostalgia wave benefiting Group B-adjacent cars heavily." },
  },
];

export interface Auction {
  id: string;
  carName: string;
  year: number;
  currentBid: number;
  timeLeft: string;
  bidCount: number;
  status: "live" | "ending-soon" | "sold";
  noReserve?: boolean;
  reserveNotMet?: boolean;
  estimate?: number;
  bidHistory?: { time: string; amount: number }[];
}

export const auctions: Auction[] = [
  {
    id: "a1", carName: "Porsche 911 SC Targa", year: 1980, currentBid: 78500, timeLeft: "2d 14h 22m", bidCount: 47, status: "live", noReserve: true, estimate: 85000,
    bidHistory: [
      { time: "Day 1, 9am", amount: 35000 }, { time: "Day 1, 2pm", amount: 42000 }, { time: "Day 1, 8pm", amount: 48000 },
      { time: "Day 2, 10am", amount: 55000 }, { time: "Day 2, 3pm", amount: 62000 }, { time: "Day 2, 9pm", amount: 68500 },
      { time: "Day 3, 8am", amount: 72000 }, { time: "Day 3, 1pm", amount: 75000 }, { time: "Day 3, 6pm", amount: 78500 },
    ],
  },
  {
    id: "a2", carName: "BMW E30 M3", year: 1988, currentBid: 94200, timeLeft: "1d 6h 45m", bidCount: 63, status: "live", estimate: 90000,
    bidHistory: [
      { time: "Day 1, 8am", amount: 50000 }, { time: "Day 1, 12pm", amount: 58000 }, { time: "Day 1, 6pm", amount: 65000 },
      { time: "Day 2, 9am", amount: 72000 }, { time: "Day 2, 2pm", amount: 78000 }, { time: "Day 2, 7pm", amount: 85000 },
      { time: "Day 3, 10am", amount: 89000 }, { time: "Day 3, 4pm", amount: 94200 },
    ],
  },
  {
    id: "a3", carName: "Toyota Land Cruiser FJ60", year: 1985, currentBid: 34500, timeLeft: "4h 12m", bidCount: 28, status: "ending-soon", noReserve: true, estimate: 32000,
    bidHistory: [
      { time: "Day 1, 9am", amount: 15000 }, { time: "Day 1, 4pm", amount: 20000 }, { time: "Day 2, 11am", amount: 24000 },
      { time: "Day 2, 6pm", amount: 28000 }, { time: "Day 3, 9am", amount: 31000 }, { time: "Day 3, 3pm", amount: 34500 },
    ],
  },
  {
    id: "a4", carName: "Ferrari 308 GTB", year: 1982, currentBid: 112000, timeLeft: "3d 2h 10m", bidCount: 31, status: "live", estimate: 95000,
    bidHistory: [
      { time: "Day 1, 10am", amount: 65000 }, { time: "Day 1, 5pm", amount: 78000 }, { time: "Day 2, 12pm", amount: 88000 },
      { time: "Day 2, 8pm", amount: 95000 }, { time: "Day 3, 11am", amount: 105000 }, { time: "Day 3, 5pm", amount: 112000 },
    ],
  },
  { id: "a5", carName: "Honda S2000 AP1", year: 2001, currentBid: 31200, timeLeft: "6h 30m", bidCount: 52, status: "ending-soon", noReserve: true, estimate: 30000, bidHistory: [{ time: "Day 1", amount: 18000 }, { time: "Day 2", amount: 24000 }, { time: "Day 3", amount: 28000 }, { time: "Day 3 PM", amount: 31200 }] },
  { id: "a6", carName: "Alfa Romeo GTV6", year: 1984, currentBid: 28400, timeLeft: "5d 18h", bidCount: 14, status: "live", reserveNotMet: true, estimate: 35000, bidHistory: [{ time: "Day 1", amount: 15000 }, { time: "Day 2", amount: 22000 }, { time: "Day 2 PM", amount: 28400 }] },
  { id: "a7", carName: "Ford Bronco", year: 1974, currentBid: 128000, timeLeft: "0h 0m", bidCount: 88, status: "sold", estimate: 120000, bidHistory: [{ time: "Day 1", amount: 60000 }, { time: "Day 2", amount: 85000 }, { time: "Day 3", amount: 100000 }, { time: "Day 4", amount: 115000 }, { time: "Final", amount: 128000 }] },
  { id: "a8", carName: "Mercedes-Benz 300SL", year: 1987, currentBid: 42800, timeLeft: "2d 8h 15m", bidCount: 22, status: "live", estimate: 40000, bidHistory: [{ time: "Day 1", amount: 20000 }, { time: "Day 2", amount: 32000 }, { time: "Day 3", amount: 42800 }] },
  { id: "a9", carName: "Porsche 944 Turbo S", year: 1988, currentBid: 52400, timeLeft: "1d 22h", bidCount: 37, status: "live", estimate: 50000, bidHistory: [{ time: "Day 1", amount: 28000 }, { time: "Day 2", amount: 38000 }, { time: "Day 3", amount: 46000 }, { time: "Day 3 PM", amount: 52400 }] },
  { id: "a10", carName: "Land Rover Defender 110", year: 1995, currentBid: 74200, timeLeft: "8h 45m", bidCount: 41, status: "ending-soon", estimate: 70000, bidHistory: [{ time: "Day 1", amount: 40000 }, { time: "Day 2", amount: 55000 }, { time: "Day 3", amount: 65000 }, { time: "Day 3 PM", amount: 74200 }] },
  { id: "a11", carName: "Lancia Delta Integrale Evo", year: 1992, currentBid: 88900, timeLeft: "0h 0m", bidCount: 56, status: "sold", estimate: 80000, bidHistory: [{ time: "Day 1", amount: 45000 }, { time: "Day 2", amount: 62000 }, { time: "Day 3", amount: 75000 }, { time: "Day 4", amount: 88900 }] },
  { id: "a12", carName: "Dodge Challenger R/T", year: 1971, currentBid: 108500, timeLeft: "4d 6h", bidCount: 19, status: "live", noReserve: true, estimate: 100000, bidHistory: [{ time: "Day 1", amount: 55000 }, { time: "Day 2", amount: 78000 }, { time: "Day 3", amount: 95000 }, { time: "Day 3 PM", amount: 108500 }] },
  { id: "a13", carName: "Fiat 124 Spider", year: 1972, currentBid: 16800, timeLeft: "3h 15m", bidCount: 24, status: "ending-soon", noReserve: true, estimate: 18000, bidHistory: [{ time: "Day 1", amount: 8000 }, { time: "Day 2", amount: 12000 }, { time: "Day 3", amount: 16800 }] },
  { id: "a14", carName: "Audi Ur-Quattro", year: 1983, currentBid: 58200, timeLeft: "11h 30m", bidCount: 33, status: "ending-soon", estimate: 55000, bidHistory: [{ time: "Day 1", amount: 30000 }, { time: "Day 2", amount: 42000 }, { time: "Day 3", amount: 52000 }, { time: "Day 3 PM", amount: 58200 }] },
  { id: "a15", carName: "Mercedes-Benz W123 300D", year: 1984, currentBid: 24600, timeLeft: "1d 4h", bidCount: 31, status: "live", noReserve: true, estimate: 22000, bidHistory: [{ time: "Day 1", amount: 10000 }, { time: "Day 2", amount: 18000 }, { time: "Day 3", amount: 24600 }] },
];

// Recently sold auctions for the Results tab
export interface SoldResult {
  id: string;
  carName: string;
  saleDate: string;
  hammerPrice: number;
  estimate: number;
  result: "above" | "below" | "at";
  bidCount: number;
  condition: string;
  noReserve: boolean;
  bidHistory?: { time: string; amount: number }[];
}

export const recentlySold: SoldResult[] = [
  { id: "rs1", carName: "1974 Ford Bronco", saleDate: "Apr 8, 2025", hammerPrice: 128000, estimate: 120000, result: "above", bidCount: 88, condition: "Excellent", noReserve: false, bidHistory: [{ time: "Day 1", amount: 60000 }, { time: "Day 2", amount: 85000 }, { time: "Day 3", amount: 100000 }, { time: "Day 4", amount: 115000 }, { time: "Final", amount: 128000 }] },
  { id: "rs2", carName: "1992 Lancia Delta Integrale Evo", saleDate: "Apr 6, 2025", hammerPrice: 88900, estimate: 80000, result: "above", bidCount: 56, condition: "Good", noReserve: true, bidHistory: [{ time: "Day 1", amount: 45000 }, { time: "Day 2", amount: 62000 }, { time: "Day 3", amount: 75000 }, { time: "Final", amount: 88900 }] },
  { id: "rs3", carName: "1987 Porsche 911 Carrera 3.2", saleDate: "Apr 5, 2025", hammerPrice: 92400, estimate: 95000, result: "below", bidCount: 34, condition: "Excellent", noReserve: false, bidHistory: [{ time: "Day 1", amount: 55000 }, { time: "Day 2", amount: 72000 }, { time: "Day 3", amount: 85000 }, { time: "Final", amount: 92400 }] },
  { id: "rs4", carName: "1985 Toyota Land Cruiser FJ60", saleDate: "Apr 4, 2025", hammerPrice: 38200, estimate: 38000, result: "at", bidCount: 42, condition: "Good", noReserve: true, bidHistory: [{ time: "Day 1", amount: 15000 }, { time: "Day 2", amount: 24000 }, { time: "Day 3", amount: 32000 }, { time: "Final", amount: 38200 }] },
  { id: "rs5", carName: "1989 BMW 325is", saleDate: "Apr 3, 2025", hammerPrice: 24800, estimate: 22000, result: "above", bidCount: 61, condition: "Good", noReserve: true, bidHistory: [{ time: "Day 1", amount: 10000 }, { time: "Day 2", amount: 16000 }, { time: "Day 3", amount: 21000 }, { time: "Final", amount: 24800 }] },
  { id: "rs6", carName: "1976 Porsche 912E", saleDate: "Apr 2, 2025", hammerPrice: 48200, estimate: 55000, result: "below", bidCount: 22, condition: "Fair", noReserve: false, bidHistory: [{ time: "Day 1", amount: 28000 }, { time: "Day 2", amount: 38000 }, { time: "Final", amount: 48200 }] },
  { id: "rs7", carName: "1971 Dodge Challenger R/T 440", saleDate: "Mar 30, 2025", hammerPrice: 115000, estimate: 100000, result: "above", bidCount: 73, condition: "Excellent", noReserve: true, bidHistory: [{ time: "Day 1", amount: 55000 }, { time: "Day 2", amount: 78000 }, { time: "Day 3", amount: 98000 }, { time: "Final", amount: 115000 }] },
  { id: "rs8", carName: "1984 Alfa Romeo GTV6", saleDate: "Mar 28, 2025", hammerPrice: 32400, estimate: 35000, result: "below", bidCount: 18, condition: "Good", noReserve: false, bidHistory: [{ time: "Day 1", amount: 18000 }, { time: "Day 2", amount: 26000 }, { time: "Final", amount: 32400 }] },
  { id: "rs9", carName: "2002 Honda S2000 AP1", saleDate: "Mar 26, 2025", hammerPrice: 34800, estimate: 30000, result: "above", bidCount: 84, condition: "Excellent", noReserve: true, bidHistory: [{ time: "Day 1", amount: 18000 }, { time: "Day 2", amount: 25000 }, { time: "Day 3", amount: 30000 }, { time: "Final", amount: 34800 }] },
  { id: "rs10", carName: "1967 Jaguar E-Type Series I", saleDate: "Mar 24, 2025", hammerPrice: 178000, estimate: 185000, result: "below", bidCount: 29, condition: "Good", noReserve: false, bidHistory: [{ time: "Day 1", amount: 100000 }, { time: "Day 2", amount: 140000 }, { time: "Day 3", amount: 165000 }, { time: "Final", amount: 178000 }] },
  { id: "rs11", carName: "1988 Porsche 944 Turbo S", saleDate: "Mar 22, 2025", hammerPrice: 58200, estimate: 50000, result: "above", bidCount: 47, condition: "Excellent", noReserve: true, bidHistory: [{ time: "Day 1", amount: 28000 }, { time: "Day 2", amount: 40000 }, { time: "Day 3", amount: 52000 }, { time: "Final", amount: 58200 }] },
  { id: "rs12", carName: "1995 Land Rover Defender 90 NAS", saleDate: "Mar 20, 2025", hammerPrice: 72400, estimate: 70000, result: "above", bidCount: 38, condition: "Good", noReserve: false, bidHistory: [{ time: "Day 1", amount: 40000 }, { time: "Day 2", amount: 55000 }, { time: "Day 3", amount: 65000 }, { time: "Final", amount: 72400 }] },
  { id: "rs13", carName: "1983 Mercedes-Benz W123 300D", saleDate: "Mar 18, 2025", hammerPrice: 26800, estimate: 22000, result: "above", bidCount: 52, condition: "Good", noReserve: true, bidHistory: [{ time: "Day 1", amount: 12000 }, { time: "Day 2", amount: 18000 }, { time: "Day 3", amount: 23000 }, { time: "Final", amount: 26800 }] },
  { id: "rs14", carName: "1966 Fiat 124 Spider", saleDate: "Mar 15, 2025", hammerPrice: 18400, estimate: 19000, result: "below", bidCount: 15, condition: "Fair", noReserve: false, bidHistory: [{ time: "Day 1", amount: 8000 }, { time: "Day 2", amount: 14000 }, { time: "Final", amount: 18400 }] },
];

export interface GarageCar {
  id: string;
  year: number;
  make: string;
  model: string;
  currentValue: number;
  purchasePrice: number;
  acquiredDate: string;
  changePercent: number;
  valueHistory: number[];
}

export const garageCars: GarageCar[] = [
  { id: "g1", year: 1981, make: "Porsche", model: "911 SC", currentValue: 124000, purchasePrice: 110000, acquiredDate: "Mar 2022", changePercent: 12.7, valueHistory: generatePriceHistory(110000, 124000, 24, 0.02) },
  { id: "g2", year: 1993, make: "Toyota", model: "Land Cruiser 80", currentValue: 44200, purchasePrice: 35600, acquiredDate: "Jun 2022", changePercent: 24.1, valueHistory: generatePriceHistory(35600, 44200, 24, 0.03) },
  { id: "g3", year: 1999, make: "Honda", model: "S2000 (AP1)", currentValue: 28800, purchasePrice: 29400, acquiredDate: "Jan 2023", changePercent: -2.1, valueHistory: generatePriceHistory(29400, 28800, 24, 0.025) },
];

export interface HeatMapMake {
  make: string;
  volume: number;
  change6mo: number;
  change1yr: number;
  change3yr: number;
}

export const heatMapData: HeatMapMake[] = [
  { make: "Porsche", volume: 342, change6mo: 8.4, change1yr: 14.2, change3yr: 42.1 },
  { make: "Ferrari", volume: 128, change6mo: 11.2, change1yr: 18.8, change3yr: 35.4 },
  { make: "Toyota", volume: 298, change6mo: 22.1, change1yr: 38.4, change3yr: 85.2 },
  { make: "BMW", volume: 234, change6mo: 5.8, change1yr: 9.4, change3yr: 28.1 },
  { make: "Alfa Romeo", volume: 87, change6mo: 7.2, change1yr: 12.1, change3yr: 31.8 },
  { make: "Honda", volume: 176, change6mo: -2.4, change1yr: -4.1, change3yr: 18.2 },
  { make: "Ford", volume: 256, change6mo: 3.2, change1yr: 8.4, change3yr: 34.6 },
  { make: "Mercedes", volume: 198, change6mo: 14.8, change1yr: 22.1, change3yr: 48.3 },
  { make: "Land Rover", volume: 112, change6mo: -1.2, change1yr: 2.4, change3yr: 22.8 },
  { make: "Jaguar", volume: 64, change6mo: 1.1, change1yr: -0.8, change3yr: 8.4 },
  { make: "Dodge", volume: 88, change6mo: 5.9, change1yr: 11.2, change3yr: 26.7 },
  { make: "Audi", volume: 76, change6mo: 6.7, change1yr: 13.8, change3yr: 38.2 },
  { make: "Lancia", volume: 42, change6mo: 9.8, change1yr: 16.4, change3yr: 52.1 },
  { make: "Fiat", volume: 94, change6mo: 4.8, change1yr: 8.9, change3yr: 24.6 },
];

export const auctionResults = [
  { date: "Mar 2026", mileage: "62,400", color: "Guards Red", condition: "Excellent", price: 128500, notes: "Matching numbers, full docs", noReserve: true },
  { date: "Feb 2026", mileage: "78,200", color: "Black", condition: "Good", price: 118400, notes: "Repainted, original engine" },
  { date: "Jan 2026", mileage: "45,100", color: "Silver", condition: "Excellent", price: 134200, notes: "Concours restoration", noReserve: true },
  { date: "Dec 2025", mileage: "91,800", color: "White", condition: "Good", price: 105800, notes: "Targa, driver quality" },
  { date: "Nov 2025", mileage: "54,300", color: "Guards Red", condition: "Excellent", price: 122400, notes: "Matching numbers" },
  { date: "Oct 2025", mileage: "112,400", color: "Beige", condition: "Fair", price: 88200, notes: "Running project", reserveNotMet: true },
  { date: "Sep 2025", mileage: "67,800", color: "Black", condition: "Good", price: 114600, notes: "Recent service", noReserve: true },
  { date: "Aug 2025", mileage: "38,200", color: "Silver", condition: "Excellent", price: 142000, notes: "Museum quality, low miles" },
  { date: "Jul 2025", mileage: "84,100", color: "Guards Red", condition: "Good", price: 108900, notes: "Sport seats, sunroof" },
  { date: "Jun 2025", mileage: "71,600", color: "Blue", condition: "Good", price: 112200, notes: "Matching numbers", noReserve: true },
  { date: "May 2025", mileage: "95,400", color: "White", condition: "Fair", price: 92400, notes: "Needs cosmetics" },
  { date: "Apr 2025", mileage: "51,200", color: "Black", condition: "Excellent", price: 126800, notes: "Complete history file" },
];

export const planFeatures = [
  { id: "alerts", name: "Price Alerts", price: 2 },
  { id: "portfolio", name: "Portfolio Tracker", price: 3 },
  { id: "live-feed", name: "Live Auction Feed", price: 4 },
  { id: "heatmap", name: "Market Heat Map", price: 2 },
  { id: "screener", name: "Advanced Screener", price: 3 },
  { id: "cost", name: "Cost of Ownership", price: 1 },
  { id: "history", name: "5-Year Price History", price: 3 },
  { id: "valuations", name: "Valuation Reports", price: 4 },
];

// Watchlist data
export interface WatchlistCar {
  id: string;
  make: string;
  model: string;
  yearStart: number;
  yearEnd: number;
  avgPrice: number;
  changePercent: number;
  priceHistory?: number[];
}

export interface Watchlist {
  id: string;
  name: string;
  cars: WatchlistCar[];
}

export const defaultWatchlists: Watchlist[] = [
  {
    id: "wl1",
    name: "Air-Cooled Watchlist",
    cars: [
      { id: "porsche-911-sc", make: "Porsche", model: "911 SC", yearStart: 1978, yearEnd: 1983, avgPrice: 118400, changePercent: 8.1, priceHistory: generatePriceHistory(95000, 118400, 12, 0.02) },
      { id: "porsche-944-turbo", make: "Porsche", model: "944 Turbo", yearStart: 1985, yearEnd: 1991, avgPrice: 38900, changePercent: 2.8, priceHistory: generatePriceHistory(35000, 38900, 12, 0.02) },
      { id: "alfa-romeo-spider", make: "Alfa Romeo", model: "Spider (Series 3)", yearStart: 1982, yearEnd: 1989, avgPrice: 34800, changePercent: 7.2, priceHistory: generatePriceHistory(28000, 34800, 12, 0.03) },
    ],
  },
  {
    id: "wl2",
    name: "JDM Targets",
    cars: [
      { id: "honda-s2000-ap1", make: "Honda", model: "S2000 (AP1)", yearStart: 1999, yearEnd: 2003, avgPrice: 28900, changePercent: -2.4, priceHistory: generatePriceHistory(31000, 28900, 12, 0.025) },
      { id: "toyota-land-cruiser-80", make: "Toyota", model: "Land Cruiser 80", yearStart: 1990, yearEnd: 1997, avgPrice: 47200, changePercent: 22.3, priceHistory: generatePriceHistory(38000, 47200, 12, 0.03) },
    ],
  },
];

// Chart annotations for car detail price charts
export interface ChartAnnotation {
  monthIndex: number; // index into the 60-month array
  label: string;
}

export const defaultAnnotations: ChartAnnotation[] = [
  { monthIndex: 8, label: "COVID dip" },
  { monthIndex: 18, label: "2021 boom" },
  { monthIndex: 26, label: "Market peak" },
  { monthIndex: 36, label: "Correction" },
  { monthIndex: 50, label: "Stabilizing" },
];

// Brand metadata
export interface BrandMeta {
  make: string;
  country: string;
  founded: number;
  segment: string;
  insight: string;
  notableSales: { car: string; price: number; date: string; vsEstimate: string }[];
}

export const brandMeta: BrandMeta[] = [
  {
    make: "Porsche", country: "German", founded: 1931, segment: "Sports & GT",
    insight: "Air-cooled models continue to dominate collector interest. The 911 SC represents the strongest value entry point in the lineup, while Turbo variants (930) command significant premiums for matching numbers examples. Younger collectors are increasingly targeting water-cooled 996/997 models as accessible alternatives.",
    notableSales: [
      { car: "1973 911 Carrera RS 2.7", price: 1420000, date: "Mar 2026", vsEstimate: "+18% above" },
      { car: "1988 944 Turbo S", price: 58200, date: "Mar 2026", vsEstimate: "+16% above" },
      { car: "1980 911 SC Targa", price: 92400, date: "Feb 2026", vsEstimate: "-3% below" },
    ],
  },
  {
    make: "Ferrari", country: "Italian", founded: 1947, segment: "Exotic & Supercar",
    insight: "Enzo-era Ferraris remain the most sought-after segment among high-end collectors, though our Ferrari index is down 9% YoY as the broader luxury market cools. Entry-level models like the 308 GTS offer relative value for new collectors entering the marque.",
    notableSales: [
      { car: "1972 365 GTB/4 Daytona", price: 685000, date: "Mar 2026", vsEstimate: "+8% above" },
      { car: "1982 308 GTS", price: 96800, date: "Feb 2026", vsEstimate: "+12% above" },
      { car: "1985 308 GTB QV", price: 78400, date: "Jan 2026", vsEstimate: "-5% below" },
    ],
  },
  {
    make: "Toyota", country: "Japanese", founded: 1937, segment: "Off-road & SUV",
    insight: "The Land Cruiser 80 Series has become one of the strongest appreciating segments in the entire collector market, driven by social media visibility and genuine off-road utility. Values have outpaced most European sports cars over the past 3 years. Clean, rust-free examples are becoming genuinely scarce.",
    notableSales: [
      { car: "1994 Land Cruiser FZJ80", price: 52400, date: "Mar 2026", vsEstimate: "+22% above" },
      { car: "1985 Land Cruiser FJ60", price: 38200, date: "Feb 2026", vsEstimate: "At estimate" },
      { car: "1997 Land Cruiser 80 Collector's Ed.", price: 64800, date: "Jan 2026", vsEstimate: "+35% above" },
    ],
  },
  {
    make: "BMW", country: "German", founded: 1916, segment: "Sports Sedan",
    insight: "The E30 M3 has firmly established itself as a blue-chip collectible, with competition-history examples regularly exceeding $150K. The broader BMW collector market benefits from strong club support and parts availability. E28 M5 and E24 M6 models are emerging as the next wave of appreciation.",
    notableSales: [
      { car: "1989 E30 M3 Sport Evo", price: 162000, date: "Mar 2026", vsEstimate: "+14% above" },
      { car: "1988 E30 M3", price: 88400, date: "Feb 2026", vsEstimate: "+5% above" },
      { car: "1987 E30 M3", price: 76200, date: "Jan 2026", vsEstimate: "-8% below" },
    ],
  },
  {
    make: "Mercedes-Benz", country: "German", founded: 1926, segment: "Luxury",
    insight: "The W123 diesel is experiencing a renaissance among younger sustainability-minded collectors who appreciate the 'million-mile' narrative. Meanwhile, classic SL models (W113 Pagoda, R107) remain stable stores of value. The market is bifurcating between accessible models and six-figure Gullwings.",
    notableSales: [
      { car: "1984 W123 300D", price: 26800, date: "Mar 2026", vsEstimate: "+22% above" },
      { car: "1987 R107 560SL", price: 42800, date: "Feb 2026", vsEstimate: "+7% above" },
      { car: "1969 W113 280SL Pagoda", price: 128000, date: "Jan 2026", vsEstimate: "-4% below" },
    ],
  },
  {
    make: "Honda", country: "Japanese", founded: 1948, segment: "Sports Car",
    insight: "The S2000 market has cooled from its 2021 peak, with modified examples dragging down averages. However, low-mile, unmodified AP1 examples continue to hold value. The collector community is increasingly discerning about originality — bone-stock cars command 30-40% premiums over modified counterparts.",
    notableSales: [
      { car: "2001 S2000 AP1 (8K miles)", price: 48200, date: "Mar 2026", vsEstimate: "+28% above" },
      { car: "2002 S2000 AP1", price: 34800, date: "Feb 2026", vsEstimate: "+16% above" },
      { car: "2000 S2000 AP1 (modified)", price: 22400, date: "Jan 2026", vsEstimate: "-18% below" },
    ],
  },
  {
    make: "Ford", country: "American", founded: 1903, segment: "Truck & SUV",
    insight: "First-generation Broncos remain a trophy asset in the collector truck market, though growth rates have normalized after explosive 2019-2021 appreciation. Uncut examples with factory V8s command the strongest premiums. The new Bronco has paradoxically increased awareness and demand for originals.",
    notableSales: [
      { car: "1974 Bronco (uncut, V8)", price: 148000, date: "Mar 2026", vsEstimate: "+12% above" },
      { car: "1971 Bronco Sport", price: 128000, date: "Feb 2026", vsEstimate: "+7% above" },
      { car: "1976 Bronco (restored)", price: 112000, date: "Jan 2026", vsEstimate: "-6% below" },
    ],
  },
  {
    make: "Lancia", country: "Italian", founded: 1906, segment: "Rally & Sport",
    insight: "The Delta Integrale is a scarcity-driven market — with only ~44,000 total production, clean examples rarely surface. European buyers continue to pay significant premiums, and US-legal 25-year imports are now commanding attention. Evo versions are the holy grail, with rust remaining the #1 concern.",
    notableSales: [
      { car: "1992 Delta Integrale Evo II", price: 98400, date: "Mar 2026", vsEstimate: "+18% above" },
      { car: "1990 Delta Integrale 16v", price: 72000, date: "Feb 2026", vsEstimate: "+11% above" },
      { car: "1989 Delta Integrale 8v", price: 54200, date: "Jan 2026", vsEstimate: "+5% above" },
    ],
  },
  {
    make: "Alfa Romeo", country: "Italian", founded: 1910, segment: "Sports & GT",
    insight: "The Spider Series 3 occupies a sweet spot — Italian pedigree and open-top driving at accessible price points. The Graduate movie association continues to drive cultural cachet. Well-maintained examples with Bosch injection are preferred, and the large surviving population caps explosive growth but ensures a stable market.",
    notableSales: [
      { car: "1986 Spider Veloce", price: 38200, date: "Mar 2026", vsEstimate: "+9% above" },
      { car: "1984 GTV6", price: 32400, date: "Feb 2026", vsEstimate: "-7% below" },
      { car: "1988 Spider Quadrifoglio", price: 42800, date: "Jan 2026", vsEstimate: "+14% above" },
    ],
  },
  {
    make: "Audi", country: "German", founded: 1909, segment: "Rally & Performance",
    insight: "The Ur-Quattro is a RADindex darling — 1980s nostalgia and Group B adjacency are powerful demand drivers. Fewer than 800 were imported to the US, ensuring genuine scarcity. The broader Audi collector market is thin but dedicated, with Sport Quattro models in another stratosphere entirely.",
    notableSales: [
      { car: "1983 Ur-Quattro (US spec)", price: 68200, date: "Mar 2026", vsEstimate: "+12% above" },
      { car: "1985 Ur-Quattro", price: 58400, date: "Feb 2026", vsEstimate: "+6% above" },
      { car: "1984 Coupe GT", price: 18200, date: "Jan 2026", vsEstimate: "+24% above" },
    ],
  },
  {
    make: "Land Rover", country: "British", founded: 1948, segment: "Off-road & SUV",
    insight: "North American Spec Defenders maintain a dedicated collector base thanks to extremely limited production runs (fewer than 500 per year). The market has matured past speculative growth, but originality commands increasing premiums. Restoration costs remain high, creating a natural price floor for clean examples.",
    notableSales: [
      { car: "1995 Defender 90 NAS (Coniston Green)", price: 82400, date: "Mar 2026", vsEstimate: "+8% above" },
      { car: "1997 Defender 90 NAS", price: 72400, date: "Feb 2026", vsEstimate: "+3% above" },
      { car: "1994 Defender 110 NAS", price: 64800, date: "Jan 2026", vsEstimate: "-5% below" },
    ],
  },
  {
    make: "Dodge", country: "American", founded: 1900, segment: "Muscle Car",
    insight: "E-body Mopars with big-block engines remain perennial auction stars. The 440 Six Pack and Hemi-powered Challengers occupy a league of their own, regularly commanding six figures. The core American muscle market is stable, with Challengers outperforming the broader American muscle index.",
    notableSales: [
      { car: "1971 Challenger R/T 440 Six Pack", price: 148000, date: "Mar 2026", vsEstimate: "+22% above" },
      { car: "1970 Challenger R/T", price: 115000, date: "Feb 2026", vsEstimate: "+15% above" },
      { car: "1972 Challenger Rallye", price: 68400, date: "Jan 2026", vsEstimate: "-3% below" },
    ],
  },
  {
    make: "Jaguar", country: "British", founded: 1922, segment: "Grand Tourer",
    insight: "The E-Type remains one of the most iconic collector cars ever produced — Enzo Ferrari called it 'the most beautiful car ever made.' However, a generational shift is underway as younger collectors show less emotional connection. Series I cars are the purest expression, but the market has consolidated since its 2014-15 peak.",
    notableSales: [
      { car: "1965 E-Type Series I Roadster", price: 198000, date: "Mar 2026", vsEstimate: "-4% below" },
      { car: "1967 E-Type Series I FHC", price: 162000, date: "Feb 2026", vsEstimate: "-8% below" },
      { car: "1963 E-Type Series I (flat floor)", price: 285000, date: "Jan 2026", vsEstimate: "+5% above" },
    ],
  },
  {
    make: "Fiat", country: "Italian", founded: 1899, segment: "Affordable Classic",
    insight: "The 124 Spider represents perhaps the best value proposition in the entire Italian collector car market — Pininfarina design, twin-cam power, and genuine driving pleasure for under $20K. As other Italian classics become unaffordable, the 124 is absorbing new collectors looking for an entry point.",
    notableSales: [
      { car: "1972 124 Spider (restored)", price: 24800, date: "Mar 2026", vsEstimate: "+18% above" },
      { car: "1978 124 Spider 2000", price: 18400, date: "Feb 2026", vsEstimate: "-3% below" },
      { car: "1969 124 Spider (early)", price: 22200, date: "Jan 2026", vsEstimate: "+12% above" },
    ],
  },
];
