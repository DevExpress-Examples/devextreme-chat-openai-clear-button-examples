import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from './App.tsx';

test('renders the links to the examples', () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Full-Page', 'Drawer', 'Popup']);
});
