import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { ConfirmProvider, ToastProvider } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Schedule from './pages/Schedule.jsx';
import Homework from './pages/Homework.jsx';
import Calendar from './pages/Calendar.jsx';
import More from './pages/More.jsx';
import Subjects from './pages/Subjects.jsx';
import SubjectPage from './pages/SubjectPage.jsx';
import Debts from './pages/Debts.jsx';
import Notes from './pages/Notes.jsx';
import Bookmarks from './pages/Bookmarks.jsx';
import Files from './pages/Files.jsx';
import Stats from './pages/Stats.jsx';
import Profile from './pages/Profile.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="schedule" element={<Schedule />} />
              <Route path="homework" element={<Homework />} />
              <Route path="calendar" element={<Calendar />} />
              <Route path="more" element={<More />} />
              <Route path="subjects" element={<Subjects />} />
              <Route path="subjects/:id" element={<SubjectPage />} />
              <Route path="debts" element={<Debts />} />
              <Route path="notes" element={<Notes />} />
              <Route path="bookmarks" element={<Bookmarks />} />
              <Route path="files" element={<Files />} />
              <Route path="stats" element={<Stats />} />
              <Route path="profile" element={<Profile />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
