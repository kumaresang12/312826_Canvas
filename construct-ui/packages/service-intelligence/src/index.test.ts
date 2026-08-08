import plugin from './index';

describe('serviceIntelligencePlugin', () => {
  it('registers the Service Intelligence route', () => {
    expect(plugin.id).toBe('service-intelligence');
    expect(plugin.routeManifest?.guestId).toBe('service-intelligence');
    expect(plugin.routeManifest?.basePath).toBe('/home/service-intelligence');
    expect(plugin.routeManifest?.routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/home/service-intelligence',
          contentChrome: 'tabular',
          layout: 'standard',
        }),
      ]),
    );
  });
});