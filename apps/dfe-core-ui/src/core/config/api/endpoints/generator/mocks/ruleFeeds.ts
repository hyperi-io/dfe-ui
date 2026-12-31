export const ruleFeeds = {
  feeds: { mockedUrl: '/api/v1/feeds' },
  sync: { mockedUrl: '/api/v1/feeds/{name}/sync' },
  items: { mockedUrl: '/api/v1/feeds/{name}/items' },
  item: { mockedUrl: '/api/v1/feeds/{name}/items/{item}' },
  choice: { mockedUrl: '/api/v1/feeds/{name}/items/{item}/choice' },
  groups: { mockedUrl: '/api/v1/rule-groups' },
  group: { mockedUrl: '/api/v1/rule-groups/{name}' },
  groupPreview: { mockedUrl: '/api/v1/rule-groups/preview' },
  decisions: { mockedUrl: '/api/v1/rule-decisions' },
  operation: { mockedUrl: '/api/v1/operations/{operation}' },
};
