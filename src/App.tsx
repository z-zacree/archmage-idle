import { createRouter, defineRoute, defineRoutes } from '@solidjs/router';
import { AppShell } from './components/AppShell';
import { SessionProvider } from './state/sessionContext';
import { OverviewView } from './views/OverviewView';
import { SkillsView } from './views/SkillsView';
import { ItemsView } from './views/ItemsView';
import { ItemDetailView } from './views/ItemDetailView';
import { LocationsView } from './views/LocationsView';

const routes = defineRoutes([
  defineRoute({ path: '/', component: OverviewView }),
  defineRoute({ path: '/skills', component: SkillsView }),
  defineRoute({ path: '/items', component: ItemsView }),
  defineRoute({ path: '/items/:id', component: ItemDetailView }),
  defineRoute({ path: '/locations', component: LocationsView }),
]);

const Router = createRouter({ routes });

export function App() {
  return (
    <SessionProvider>
      <Router>{(props) => <AppShell>{props.children}</AppShell>}</Router>
    </SessionProvider>
  );
}
