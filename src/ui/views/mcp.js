  const mcpTitle = el('strong'); bindText(mcpTitle, 'tabMcp');
  const mcpPending = el('span'); bindText(mcpPending, 'mcpPending');
  views.mcp.append(el('div', { class: 'mcp-placeholder' }, biIcon('plug', 28), mcpTitle, mcpPending));
