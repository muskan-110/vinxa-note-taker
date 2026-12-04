import { Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage';
import Meeting from './pages/Meeting';
import MeetingHistory from './pages/MeetingHistory';
import MeetingNotes from './pages/MeetingNotes';
import PastMeetingSearch from './pages/PastMeetingSearch';
import SharedNotes from './pages/SharedNotes';

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/meeting" element={<Meeting />} />
      <Route path="/meetings" element={<MeetingHistory />} />
      <Route path="/meeting/:id" element={<MeetingNotes />} />
      <Route path="/search" element={<PastMeetingSearch />} />
      <Route path="/shared/:token" element={<SharedNotes />} />
    </Routes>
  );
}

export default App;
