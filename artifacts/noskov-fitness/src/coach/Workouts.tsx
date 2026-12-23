/**
 * Workouts (new console): the library review (decision 0040) and the old Workouts page (library import and search) until
 * it is retired. Olga's demo clips moved to Movements (decision 0050).
 */
import { Redirect, useLocation, useSearch } from 'wouter';
import WorkoutsPage from '@/pages/workouts';
import { Legacy } from './Shell';
import Library from './Library';

export default function WorkoutsScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  if (sp.get('tab') === 'clips') return <Redirect to="/movements" replace />;
  const tab = sp.get('tab') === 'old' ? 'old' : 'library';
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Workouts</h1>
        <div className="tabs" role="group" aria-label="Show">
          <button type="button" aria-pressed={tab === 'library'} onClick={() => navigate('/workouts')}>Library</button>
          <button type="button" aria-pressed={tab === 'old'} onClick={() => navigate('/workouts?tab=old')}>Import and search (old page)</button>
        </div>
      </div>
      {tab === 'library' ? <Library /> : <Legacy><WorkoutsPage /></Legacy>}
    </div>
  );
}
