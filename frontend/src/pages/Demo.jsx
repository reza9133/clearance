import { Link } from "react-router-dom";
import VideoPlayer from "../components/VideoPlayer.jsx";
import { SectionHead } from "../components/ui.jsx";

export default function Demo() {
  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>Walkthrough</h1>
      <p className="lede">A short screen tour of every desk: connect a wallet, switch to Studionet, file a licence, get a ruling, buy a permit, and audit a page. Press any chapter to play from that moment, or drag the bar to any second.</p>
      <VideoPlayer />
      <SectionHead title="Try it yourself" aside="The video was recorded in demo mode, with sample data." />
      <p>The walkthrough runs on a simulated chain so that nothing depends on network speed. The real site behaves the same way, only with live Studionet transactions that take a little longer. Start at <Link to="/docs/quick-start">the quick start</Link> or open the <Link to="/registry">registry</Link>.</p>
    </>
  );
}
