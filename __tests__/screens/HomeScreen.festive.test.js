import React from 'react';
import { render, waitFor, fireEvent } from '@testing-library/react-native';
import HomeScreen from '../../screens/HomeScreen';
import { UserContext } from '../../context/UserContext';
import { NotificationsContext } from '../../context/NotificationsContext';
import { DISTRICTS, CONGREGATIONS } from '../../constants/config';

// The festive Home header: tree beside the name, snow, no version chip. The
// normal header is covered in HomeScreen.test.js; the theme is pinned here so
// neither file depends on today's date.
jest.mock('../../constants/theme', () => ({
  ...jest.requireActual('../../constants/theme'),
  usesFestiveTheme: true,
}));

jest.mock('../../services/firestoreService', () => ({
  getUpcomingEvents: jest.fn(),
  getLiveStatus: jest.fn(),
  subscribeToNotifications: jest.fn(),
}));

jest.mock('../../services/pushNotificationService', () => ({
  setAppIconBadge: jest.fn(),
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: (cb) => require('react').useEffect(cb, [cb]),
}));

import { getUpcomingEvents, getLiveStatus } from '../../services/firestoreService';

const mockUser = {
  uid: 'uid-1',
  name: 'Prayburn',
  role: 'member',
  status: 'approved',
};

const renderHome = (user = mockUser) => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  return render(
    <UserContext.Provider value={{ user, onLogin: jest.fn(), onLogout: jest.fn() }}>
      <HomeScreen navigation={navigation} />
    </UserContext.Provider>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  getUpcomingEvents.mockResolvedValue([]);
  getLiveStatus.mockResolvedValue({ isLive: false, title: '' });
});


describe('HomeScreen festive header', () => {
  it('puts the Christmas tree beside the name', async () => {
    const { getByTestId, getByText } = renderHome();
    await waitFor(() => expect(getByText(/Prayburn/)).toBeTruthy());

    expect(getByTestId('christmas-tree', { includeHiddenElements: true })).toBeTruthy();
  });

  it('snows over the header', async () => {
    const { getByTestId, getByText } = renderHome();
    await waitFor(() => expect(getByText(/Prayburn/)).toBeTruthy());

    expect(getByTestId('snowfall', { includeHiddenElements: true })).toBeTruthy();
  });

  it('has no version chip in the festive header either', async () => {
    const { getByText, queryByText } = renderHome();
    await waitFor(() => expect(getByText(/Prayburn/)).toBeTruthy());

    expect(queryByText(/Current release/i)).toBeNull();
    expect(queryByText(/^v\d+\.\d+\.\d+$/)).toBeNull();
  });

  it('keeps everything else in the header', async () => {
    const { getByText } = renderHome({ ...mockUser, district: 'Boland' });

    await waitFor(() => expect(getByText('I Love My Church')).toBeTruthy());
    expect(getByText(/Good (morning|afternoon|evening), beloved/i)).toBeTruthy();
    expect(getByText(/Prayburn/)).toBeTruthy();
    expect(getByText(/Boland District/)).toBeTruthy();
  });
});
