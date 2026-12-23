import { Outlet } from "react-router-dom";
import { useDefaultWatchlistSync } from "@/hooks/use-default-watchlist-sync";

const WatchlistSync = () => {
  useDefaultWatchlistSync();
  return <Outlet />;
};

export default WatchlistSync;
