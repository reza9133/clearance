import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Home from "./pages/Home.jsx";
import Registry from "./pages/Registry.jsx";
import WorkPage from "./pages/WorkPage.jsx";
import Licensor from "./pages/Licensor.jsx";
import Applicant from "./pages/Applicant.jsx";
import Permits from "./pages/Permits.jsx";
import Account from "./pages/Account.jsx";
import Ledger from "./pages/Ledger.jsx";
import Docs from "./pages/Docs.jsx";
import Demo from "./pages/Demo.jsx";
import { Empty } from "./components/ui.jsx";
import { Link } from "react-router-dom";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="registry" element={<Registry />} />
        <Route path="work/:id" element={<WorkPage />} />
        <Route path="licensor" element={<Licensor />} />
        <Route path="applicant" element={<Applicant />} />
        <Route path="permits" element={<Permits />} />
        <Route path="account" element={<Account />} />
        <Route path="ledger" element={<Ledger />} />
        <Route path="docs" element={<Docs />} />
        <Route path="docs/:section" element={<Docs />} />
        <Route path="demo" element={<Demo />} />
        <Route path="*" element={<Empty title="Nothing filed here" action={<Link className="btn" to="/">Back to the desk</Link>}>This page does not exist.</Empty>} />
      </Route>
    </Routes>
  );
}
