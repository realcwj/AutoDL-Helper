  const mcpTitle = el('strong'); bindText(mcpTitle, 'mcpUserscriptTitle');
  const mcpDesc = el('span', { class: 'mcp-placeholder-desc' }); bindText(mcpDesc, 'mcpUserscriptDesc');
  const mcpLinkLabel = el('span'); bindText(mcpLinkLabel, 'mcpUserscriptLink');
  const mcpLink = el('a', {
    class: 'btn-link primary',
    href: `${REPO_URL}#readme`,
    target: '_blank',
    rel: 'noopener noreferrer'
  }, biIcon('external', 12), mcpLinkLabel);
  views.mcp.append(el('div', { class: 'mcp-placeholder' }, biIcon('plug', 30), mcpTitle, mcpDesc, mcpLink));
