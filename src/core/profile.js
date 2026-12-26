  function formatYuan(milli) {
    return typeof milli === 'number' && Number.isFinite(milli) ? `¥${(milli / 1000).toFixed(2)}` : '';
  }
  function formatDateTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function strOrEmpty(value) {
    return value === null || value === undefined ? '' : String(value).trim();
  }
  function formatProfileData(user = null, member = null, wallet = null) {
    const u = user && typeof user === 'object' ? user : null;
    const m = member && typeof member === 'object' ? member : null;
    const w = wallet && typeof wallet === 'object' ? wallet : null;
    const memberLevel = strOrEmpty(m?.member_level);
    const memberLevelText = !memberLevel ? '' :
      memberLevel === 'member_user' ? tr('profileMemberMember') :
      memberLevel === 'normal_user' ? tr('profileMemberNormal') :
      memberLevel === 'vip_user' ? tr('profileMemberVip') : memberLevel;
    const acqMode = strOrEmpty(m?.level_acq_mode);
    const acqModeText = !acqMode ? '' : acqMode === 'vip_student' ? tr('profileAcqStudent') : acqMode;
    const certText = v => (v === 1 || v === true) ? tr('profileVerified') : (v === 0 || v === false) ? tr('profileUnverified') : '';
    const certTone = v => (v === 1 || v === true) ? 'ok' : (v === 0 || v === false) ? 'muted' : '';
    const statusRaw = strOrEmpty(u?.status);
    const statusText = !statusRaw ? '' : statusRaw === 'normal' ? tr('profileStateNormal') : statusRaw;
    const phone = u?.phone ? `${strOrEmpty(u.phone_area) ? `${strOrEmpty(u.phone_area)} ` : ''}${strOrEmpty(u.phone)}` : '';
    const numOrEmpty = v => (typeof v === 'number' && Number.isFinite(v)) ? String(v) : '';
    return {
      walletCards: [
        { key: 'assets', labelKey: 'profileAssets', value: formatYuan(w?.assets), tone: 'blue' },
        { key: 'blocked', labelKey: 'profileBlocked', value: formatYuan(w?.blocked_asset), tone: '' },
        { key: 'voucher', labelKey: 'profileVoucher', value: formatYuan(w?.voucher_balance), tone: 'green' },
        { key: 'coupons', labelKey: 'profileCoupons', value: (typeof w?.available_coupon_num === 'number' && Number.isFinite(w.available_coupon_num)) ? tr('profileCouponUnit', { n: w.available_coupon_num }) : '', tone: '' }
      ],
      basicFields: [
        { key: 'username', labelKey: 'profileUsername', value: strOrEmpty(u?.username) },
        { key: 'id', labelKey: 'profileUserId', value: numOrEmpty(u?.id), mono: true },
        { key: 'nickname', labelKey: 'profileNickname', value: strOrEmpty(u?.nickname) },
        { key: 'status', labelKey: 'profileStatus', value: statusText, badgeTone: statusRaw === 'normal' ? 'ok' : '' },
        { key: 'uuid', labelKey: 'profileUuid', value: strOrEmpty(u?.uuid), mono: true, span2: true },
        { key: 'phone', labelKey: 'profilePhone', value: phone, mono: true },
        { key: 'email', labelKey: 'profileEmail', value: strOrEmpty(u?.email) },
        { key: 'wechat', labelKey: 'profileWechat', value: u ? tr(u.open_id_bind_at || u.open_id ? 'profileBound' : 'profileUnbound') : '', badgeTone: u && (u.open_id_bind_at || u.open_id) ? 'ok' : u ? 'muted' : '' },
        { key: 'createdAt', labelKey: 'profileCreatedAt', value: formatDateTime(u?.created_at), mono: true },
        { key: 'loggedInAt', labelKey: 'profileLoggedInAt', value: formatDateTime(u?.logged_in_at), mono: true }
      ],
      memberFields: [
        { key: 'memberLevel', labelKey: 'profileMemberLevel', value: memberLevelText, badgeTone: memberLevel === 'member_user' || memberLevel === 'vip_user' ? 'blue' : memberLevel ? 'muted' : '' },
        { key: 'growth', labelKey: 'profileGrowth', value: numOrEmpty(m?.growth_value) },
        { key: 'acqMode', labelKey: 'profileAcqMode', value: acqModeText },
        { key: 'memberDeadline', labelKey: 'profileMemberDeadline', value: formatDateTime(m?.member_deadline), mono: true },
        { key: 'realName', labelKey: 'profileRealName', value: certText(m?.real_name), badgeTone: certTone(m?.real_name) },
        { key: 'realNameDeadline', labelKey: 'profileRealNameDeadline', value: formatDateTime(m?.real_name_deadline), mono: true },
        { key: 'student', labelKey: 'profileStudent', value: certText(m?.student), badgeTone: certTone(m?.student) },
        { key: 'studentDeadline', labelKey: 'profileStudentDeadline', value: formatDateTime(m?.student_deadline), mono: true },
        { key: 'eduEmail', labelKey: 'profileEduEmail', value: strOrEmpty(m?.education_email), span2: true },
        { key: 'enterprise', labelKey: 'profileEnterprise', value: certText(m?.enterprise), badgeTone: certTone(m?.enterprise) },
        { key: 'enterpriseDeadline', labelKey: 'profileEnterpriseDeadline', value: formatDateTime(m?.enterprise_deadline), mono: true }
      ],
      walletFields: [
        { key: 'accumulate', labelKey: 'profileAccumulate', value: formatYuan(w?.accumulate) },
        { key: 'totalRecharge', labelKey: 'profileTotalRecharge', value: formatYuan(w?.total_recharge_asset) },
        { key: 'expireVoucher', labelKey: 'profileExpireVoucher', value: numOrEmpty(w?.to_expire_voucher_num) },
        { key: 'remittance', labelKey: 'profileRemittance', value: strOrEmpty(w?.remittance_code), mono: true },
        { key: 'maxInstances', labelKey: 'profileMaxInstances', value: numOrEmpty(u?.max_instance_num) },
        { key: 'maxSubUsers', labelKey: 'profileMaxSubUsers', value: numOrEmpty(u?.sub_user_num) },
        { key: 'maxImages', labelKey: 'profileMaxImages', value: numOrEmpty(u?.private_image_num) }
      ]
    };
  }
  function extractWxQrContent(qrcodeUrl) {
    try {
      const parsed = new URL(String(qrcodeUrl || '').trim());
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'mp.weixin.qq.com') return '';
      const ticket = parsed.searchParams.get('ticket') || '';
      if (!ticket) return '';
      const b64 = ticket.replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const bin = atob(padded);
      const m = bin.match(/https?:\/\/weixin\.qq\.com\/q\/[A-Za-z0-9_-]+/);
      return m ? m[0] : '';
    } catch {
      return '';
    }
  }
  function normalizeWxLoginData(data) {
    const uuid = strOrEmpty(data?.uuid);
    const qrcodeUrl = strOrEmpty(data?.qrcode_url);
    const expireSeconds = Number(data?.expire_seconds);
    if (!uuid || !qrcodeUrl) throw new Error(tr('profileWxInvalidQr'));
    let parsed;
    try { parsed = new URL(qrcodeUrl); } catch { throw new Error(tr('profileWxInvalidQr')); }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'mp.weixin.qq.com') throw new Error(tr('profileWxInvalidQr'));
    return {
      uuid,
      qrcodeUrl: parsed.href,
      qrContent: extractWxQrContent(parsed.href),
      expireSeconds: Number.isFinite(expireSeconds) && expireSeconds > 0 ? Math.floor(expireSeconds) : 180
    };
  }
  function formatStoredUser(user) {
    const u = user && typeof user === 'object' ? user : {};
    const out = {
      username: strOrEmpty(u.username),
      id: typeof u.id === 'number' && Number.isFinite(u.id) ? u.id : undefined,
      instance_limit: typeof u.max_instance_num === 'number' ? u.max_instance_num : (typeof u.instance_limit === 'number' ? u.instance_limit : undefined),
      max_file_transfer_per_day: typeof u.max_file_transfer_per_day === 'number' ? u.max_file_transfer_per_day : undefined,
      uuid: strOrEmpty(u.uuid),
      backstage_role: strOrEmpty(u.backstage_role),
      limit_recharge: Boolean(u.limit_recharge),
      permission_codes: Array.isArray(u.permission_codes) ? u.permission_codes : []
    };
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
  }
