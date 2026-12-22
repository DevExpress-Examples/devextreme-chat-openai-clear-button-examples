import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import App from '../../App.vue';
import Home from '../../pages/index.vue';

describe('App', () => {
  it('renders the links to the examples', async() => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: Home }],
    });
    await router.push('/');

    const wrapper = mount(App, { global: { plugins: [router] } });

    expect(wrapper.findAll('a').map((link) => link.text())).toEqual(['Full-Page', 'Drawer', 'Popup']);
    wrapper.unmount();
  });
});
