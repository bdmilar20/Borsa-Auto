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
}

export const cars: Car[] = [
  { id: "porsche-911-sc", make: "Porsche", model: "911 SC", yearStart: 1978, yearEnd: 1983, avgPrice: 118400, change3mo: 4.2, change6mo: 8.1, change1yr: 14.3, auctionVolume: 87, priceHistory: generatePriceHistory(72000, 118400, 60, 0.025) },
  { id: "toyota-land-cruiser-80", make: "Toyota", model: "Land Cruiser 80", yearStart: 1990, yearEnd: 1997, avgPrice: 47200, change3mo: 12.1, change6mo: 22.3, change1yr: 38.7, auctionVolume: 134, priceHistory: generatePriceHistory(22000, 47200, 60, 0.04) },
  { id: "ferrari-308-gts", make: "Ferrari", model: "308 GTS", yearStart: 1975, yearEnd: 1985, avgPrice: 84200, change3mo: 5.8, change6mo: 11.1, change1yr: 18.2, auctionVolume: 42, priceHistory: generatePriceHistory(48000, 84200, 60, 0.03) },
  { id: "honda-s2000-ap1", make: "Honda", model: "S2000 (AP1)", yearStart: 1999, yearEnd: 2003, avgPrice: 28900, change3mo: -1.2, change6mo: -2.4, change1yr: -4.1, auctionVolume: 156, priceHistory: generatePriceHistory(32000, 28900, 60, 0.035) },
  { id: "bmw-e30-m3", make: "BMW", model: "E30 M3", yearStart: 1986, yearEnd: 1991, avgPrice: 82500, change3mo: 2.1, change6mo: 5.4, change1yr: 9.8, auctionVolume: 38, priceHistory: generatePriceHistory(52000, 82500, 60, 0.03) },
  { id: "alfa-romeo-spider", make: "Alfa Romeo", model: "Spider (Series 3)", yearStart: 1982, yearEnd: 1989, avgPrice: 34800, change3mo: 3.4, change6mo: 7.2, change1yr: 12.1, auctionVolume: 67, priceHistory: generatePriceHistory(20000, 34800, 60, 0.04) },
  { id: "ford-bronco-early", make: "Ford", model: "Bronco (1st Gen)", yearStart: 1966, yearEnd: 1977, avgPrice: 142000, change3mo: 1.8, change6mo: 3.2, change1yr: 8.4, auctionVolume: 92, priceHistory: generatePriceHistory(95000, 142000, 60, 0.025) },
  { id: "mercedes-w123", make: "Mercedes-Benz", model: "W123 300D", yearStart: 1976, yearEnd: 1985, avgPrice: 22400, change3mo: 6.2, change6mo: 14.8, change1yr: 22.1, auctionVolume: 78, priceHistory: generatePriceHistory(12000, 22400, 60, 0.04) },
  { id: "porsche-944-turbo", make: "Porsche", model: "944 Turbo", yearStart: 1985, yearEnd: 1991, avgPrice: 38900, change3mo: 1.1, change6mo: 2.8, change1yr: 6.2, auctionVolume: 54, priceHistory: generatePriceHistory(28000, 38900, 60, 0.03) },
  { id: "land-rover-defender-90", make: "Land Rover", model: "Defender 90", yearStart: 1993, yearEnd: 1997, avgPrice: 68400, change3mo: -0.8, change6mo: -1.2, change1yr: 2.4, auctionVolume: 45, priceHistory: generatePriceHistory(62000, 68400, 60, 0.025) },
  { id: "jaguar-e-type", make: "Jaguar", model: "E-Type Series I", yearStart: 1961, yearEnd: 1968, avgPrice: 185000, change3mo: 0.4, change6mo: 1.1, change1yr: -0.8, auctionVolume: 24, priceHistory: generatePriceHistory(192000, 185000, 60, 0.02) },
  { id: "dodge-challenger-rt", make: "Dodge", model: "Challenger R/T", yearStart: 1970, yearEnd: 1974, avgPrice: 98700, change3mo: 2.8, change6mo: 5.9, change1yr: 11.2, auctionVolume: 33, priceHistory: generatePriceHistory(68000, 98700, 60, 0.03) },
  { id: "lancia-delta-integrale", make: "Lancia", model: "Delta Integrale", yearStart: 1987, yearEnd: 1993, avgPrice: 78200, change3mo: 4.5, change6mo: 9.8, change1yr: 16.4, auctionVolume: 18, priceHistory: generatePriceHistory(42000, 78200, 60, 0.035) },
  { id: "fiat-124-spider", make: "Fiat", model: "124 Spider", yearStart: 1966, yearEnd: 1985, avgPrice: 19800, change3mo: 2.2, change6mo: 4.8, change1yr: 8.9, auctionVolume: 89, priceHistory: generatePriceHistory(12000, 19800, 60, 0.04) },
  { id: "audi-ur-quattro", make: "Audi", model: "Ur-Quattro", yearStart: 1980, yearEnd: 1991, avgPrice: 62400, change3mo: 3.1, change6mo: 6.7, change1yr: 13.8, auctionVolume: 22, priceHistory: generatePriceHistory(38000, 62400, 60, 0.03) },
];

export interface Auction {
  id: string;
  carName: string;
  year: number;
  currentBid: number;
  timeLeft: string;
  bidCount: number;
  status: "live" | "ending-soon" | "sold";
}

export const auctions: Auction[] = [
  { id: "a1", carName: "Porsche 911 SC Targa", year: 1980, currentBid: 78500, timeLeft: "2d 14h 22m", bidCount: 47, status: "live" },
  { id: "a2", carName: "BMW E30 M3", year: 1988, currentBid: 94200, timeLeft: "1d 6h 45m", bidCount: 63, status: "live" },
  { id: "a3", carName: "Toyota Land Cruiser FJ60", year: 1985, currentBid: 34500, timeLeft: "4h 12m", bidCount: 28, status: "ending-soon" },
  { id: "a4", carName: "Ferrari 308 GTB", year: 1982, currentBid: 112000, timeLeft: "3d 2h 10m", bidCount: 31, status: "live" },
  { id: "a5", carName: "Honda S2000 AP1", year: 2001, currentBid: 31200, timeLeft: "6h 30m", bidCount: 52, status: "ending-soon" },
  { id: "a6", carName: "Alfa Romeo GTV6", year: 1984, currentBid: 28400, timeLeft: "5d 18h", bidCount: 14, status: "live" },
  { id: "a7", carName: "Ford Bronco", year: 1974, currentBid: 128000, timeLeft: "0h 0m", bidCount: 88, status: "sold" },
  { id: "a8", carName: "Mercedes-Benz 300SL", year: 1987, currentBid: 42800, timeLeft: "2d 8h 15m", bidCount: 22, status: "live" },
  { id: "a9", carName: "Porsche 944 Turbo S", year: 1988, currentBid: 52400, timeLeft: "1d 22h", bidCount: 37, status: "live" },
  { id: "a10", carName: "Land Rover Defender 110", year: 1995, currentBid: 74200, timeLeft: "8h 45m", bidCount: 41, status: "ending-soon" },
  { id: "a11", carName: "Lancia Delta Integrale Evo", year: 1992, currentBid: 88900, timeLeft: "0h 0m", bidCount: 56, status: "sold" },
  { id: "a12", carName: "Dodge Challenger R/T", year: 1971, currentBid: 108500, timeLeft: "4d 6h", bidCount: 19, status: "live" },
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
  { date: "Mar 2026", mileage: "62,400", color: "Guards Red", condition: "Excellent", price: 128500, notes: "Matching numbers, full docs" },
  { date: "Feb 2026", mileage: "78,200", color: "Black", condition: "Good", price: 118400, notes: "Repainted, original engine" },
  { date: "Jan 2026", mileage: "45,100", color: "Silver", condition: "Excellent", price: 134200, notes: "Concours restoration" },
  { date: "Dec 2025", mileage: "91,800", color: "White", condition: "Good", price: 105800, notes: "Targa, driver quality" },
  { date: "Nov 2025", mileage: "54,300", color: "Guards Red", condition: "Excellent", price: 122400, notes: "Matching numbers" },
  { date: "Oct 2025", mileage: "112,400", color: "Beige", condition: "Fair", price: 88200, notes: "Running project" },
  { date: "Sep 2025", mileage: "67,800", color: "Black", condition: "Good", price: 114600, notes: "Recent service" },
  { date: "Aug 2025", mileage: "38,200", color: "Silver", condition: "Excellent", price: 142000, notes: "Museum quality, low miles" },
  { date: "Jul 2025", mileage: "84,100", color: "Guards Red", condition: "Good", price: 108900, notes: "Sport seats, sunroof" },
  { date: "Jun 2025", mileage: "71,600", color: "Blue", condition: "Good", price: 112200, notes: "Matching numbers" },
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
  { id: "hagerty", name: "Hagerty Valuations", price: 4 },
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
      { id: "porsche-911-sc", make: "Porsche", model: "911 SC", yearStart: 1978, yearEnd: 1983, avgPrice: 118400, changePercent: 8.1 },
      { id: "porsche-944-turbo", make: "Porsche", model: "944 Turbo", yearStart: 1985, yearEnd: 1991, avgPrice: 38900, changePercent: 2.8 },
      { id: "alfa-romeo-spider", make: "Alfa Romeo", model: "Spider (Series 3)", yearStart: 1982, yearEnd: 1989, avgPrice: 34800, changePercent: 7.2 },
    ],
  },
  {
    id: "wl2",
    name: "JDM Targets",
    cars: [
      { id: "honda-s2000-ap1", make: "Honda", model: "S2000 (AP1)", yearStart: 1999, yearEnd: 2003, avgPrice: 28900, changePercent: -2.4 },
      { id: "toyota-land-cruiser-80", make: "Toyota", model: "Land Cruiser 80", yearStart: 1990, yearEnd: 1997, avgPrice: 47200, changePercent: 22.3 },
    ],
  },
];
