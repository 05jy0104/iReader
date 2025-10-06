// ===== 状态管理 =====
class ReactState {
  constructor(initialState) {
    this.state = initialState;
    this.listeners = [];
  }
  setState(newState) {
    this.state = { ...this.state, ...newState };
    this.listeners.forEach(l => l(this.state));
  }
  subscribe(l) { this.listeners.push(l); return () => this.listeners = this.listeners.filter(x => x !== l); }
  getState() { return this.state; }
}

// ===== 用户服务 =====
class UserService {
  constructor() {
    this.users = this.loadUsers();
    this.currentUser = this.loadCurrentUser();
  }
  loadUsers() { const u = localStorage.getItem('ireader_users'); return u ? JSON.parse(u) : []; }
  saveUsers() { localStorage.setItem('ireader_users', JSON.stringify(this.users)); }
  loadCurrentUser() { const u = localStorage.getItem('ireader_current_user'); return u ? JSON.parse(u) : null; }
  saveCurrentUser(user) {
    if (user) localStorage.setItem('ireader_current_user', JSON.stringify(user));
    else localStorage.removeItem('ireader_current_user');
    this.currentUser = user;
  }
  register(username, email, password) {
    if (this.users.find(u => u.username === username)) return { success: false, message: '用户名已存在' };
    if (this.users.find(u => u.email === email)) return { success: false, message: '邮箱已被注册' };
    const newUser = {
      id: Date.now(), username, email,
      password: this.hashPassword(password),
      avatar: this.generateAvatar(username),
      createdAt: new Date().toISOString(),
      lastLogin: null,
      readingStats: { totalBooks: 0, totalReadingTime: 0, totalPages: 0 }
    };
    this.users.push(newUser); this.saveUsers();
    return { success: true, message: '注册成功', user: newUser };
  }
  login(username, password) {
    const user = this.users.find(u => u.username === username);
    if (!user) return { success: false, message: '用户名不存在' };
    if (user.password !== this.hashPassword(password)) return { success: false, message: '密码错误' };
    user.lastLogin = new Date().toISOString(); this.saveUsers(); this.saveCurrentUser(user);
    return { success: true, message: '登录成功', user };
  }
  logout() { this.saveCurrentUser(null); return { success: true, message: '登出成功' }; }
  getCurrentUser() { return this.currentUser; }
  isLoggedIn() { return this.currentUser !== null; }
  generateAvatar(username) {
    const first = username.charAt(0).toUpperCase();
    return first.match(/[A-Z]/) ? first : 'U';
  }
  hashPassword(p) {
    let h = 0; for (let i = 0; i < p.length; i++) { h = ((h << 5) - h) + p.charCodeAt(i); h = h & h; } return h.toString();
  }
}

// ===== 书籍服务 =====
class BookService {
  constructor() {
    this.books = [{ id: 1, title: 'React实战指南', author: '张明', progress: 30, cover: 'R', lastRead: '2023-06-15', content: null }];
    const local = localStorage.getItem('ireader_books');
    if (local) this.books = JSON.parse(local);
  }
  saveBooks() { localStorage.setItem('ireader_books', JSON.stringify(this.books)); }
  getBooks() { return this.books; }
  updateBookProgress(bookId, progress) {
    const book = this.books.find(b => b.id === bookId);
    if (book) { book.progress = progress; this.saveBooks(); return true; } return false;
  }
  importBook(file, content) {
    const newBook = {
      id: Date.now(),
      title: file.name.replace(/\.txt$/i, ''),
      author: '未知作者',
      progress: 0,
      cover: this.generateCover(file.name),
      lastRead: new Date().toISOString().split('T')[0],
      content
    };
    this.books.push(newBook);
    this.saveBooks();
    return newBook;
  }
  deleteBook(bookId) {
    const idx = this.books.findIndex(b => b.id === bookId);
    if (idx === -1) return false;
    this.books.splice(idx, 1);
    this.saveBooks();
    return true;
  }
  generateCover(filename) {
    const first = filename.charAt(0).toUpperCase(); return first.match(/[A-Z]/) ? first : 'B';
  }
}

// ===== 平台检测 =====
class UniAppPlatform {
  static isMobile() { return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent); }
  static isWeChat() { return /MicroMessenger/i.test(navigator.userAgent); }
  static getPlatform() { if (this.isWeChat()) return 'wechat'; if (this.isMobile()) return 'mobile'; return 'web'; }
}

// ===== 主应用 =====
class IReaderApp {
  constructor() {
    this.appState = new ReactState({
      currentBookId: 1, currentPageNum: 1, totalPagesNum: 156,
      theme: 'light', fontSize: 16, lineHeight: 1.6, margin: 30,
      isLoggedIn: false, currentUser: null
    });
    this.bookService = new BookService();
    this.userService = new UserService();
    this.platform = UniAppPlatform.getPlatform();
    this.bookmarkKey = 'ireader_bookmarks';
    this.bookmarks = this.loadBookmarks();
    this.pageSize = 600;
    this.pages = [];
    this.currentPageIndex = 0;
    this.elements = {};
    this.init();
  }

  init() {
    this.cacheElements();
    this.checkAuth();
    this.renderBookList();
    this.renderBookmarks();
    this.updatePageInfo();
    this.setupEventListeners();
    this.applyTheme(this.appState.getState().theme);
    const state = this.appState.getState();
    this.elements.readerContent.style.fontSize = `${state.fontSize}px`;
    this.elements.readerContent.style.lineHeight = state.lineHeight;
    this.elements.readerContent.style.padding = `${state.margin}px`;
    setTimeout(() => document.querySelectorAll('.react-component').forEach(el => el.classList.add('loaded')), 100);
    console.log(`iReader启动 - 平台: ${this.platform}`);
  }

  cacheElements() {
    this.elements = {
      bookList: document.getElementById('bookList'),
      bookmarkList: document.getElementById('bookmarkList'),
      readerContent: document.getElementById('readerContent'),
      toggleSidebar: document.getElementById('toggleSidebar'),
      sidebar: document.getElementById('sidebar'),
      sidebarClose: document.getElementById('sidebarClose'),
      settingsBtn: document.getElementById('settingsBtn'),
      closeSettings: document.getElementById('closeSettings'),
      settingsPanel: document.getElementById('settingsPanel'),
      fontSizeSlider: document.getElementById('fontSizeSlider'),
      fontSizeValue: document.getElementById('fontSizeValue'),
      lineHeightSlider: document.getElementById('lineHeightSlider'),
      lineHeightValue: document.getElementById('lineHeightValue'),
      marginSlider: document.getElementById('marginSlider'),
      marginValue: document.getElementById('marginValue'),
      themeOptions: document.querySelectorAll('.theme-option'),
      fontDecrease: document.getElementById('fontDecrease'),
      fontIncrease: document.getElementById('fontIncrease'),
      themeToggle: document.getElementById('themeToggle'),
      prevPage: document.getElementById('prevPage'),
      nextPage: document.getElementById('nextPage'),
      currentPage: document.getElementById('currentPage'),
      totalPages: document.getElementById('totalPages'),
      progressFill: document.getElementById('progressFill'),
      progressText: document.getElementById('progressText'),
      timeRemaining: document.getElementById('timeRemaining'),
      fileInput: document.getElementById('fileInput'),
      headerControls: document.querySelector('.header-controls'),
      addBookmarkBtn: document.getElementById('addBookmarkBtn')
    };
  }

  // ===== 书签功能 =====
  loadBookmarks() {
    const raw = localStorage.getItem(this.bookmarkKey);
    return raw ? JSON.parse(raw) : [];
  }
  saveBookmarks() {
    localStorage.setItem(this.bookmarkKey, JSON.stringify(this.bookmarks));
  }

  /* 修复后：始终保证标题存在并持久化 */
  renderBookmarks() {
    const list = this.elements.bookmarkList;
    list.innerHTML = '';

    /* 1. 补全标题 + 持久化 */
    this.bookmarks.forEach((bm, idx) => {
      if (!bm.title || bm.title.trim() === '') {
        bm.title = `书签${idx + 1}`;
      }
    });
    this.saveBookmarks();   // 关键修复①

    /* 2. 渲染 DOM */
    this.bookmarks.forEach((bm, idx) => {
      const item = document.createElement('div');
      item.className = 'book-item react-component';
      item.dataset.index = idx;
      item.innerHTML = `
        <div class="book-cover"><i class="fas fa-bookmark"></i></div>
        <div class="book-info">
          <div class="book-title">${bm.title}</div>
          <div class="book-author">第 ${bm.page} 页 · ${new Date(bm.time).toLocaleString()}</div>
        </div>`;

      /* 3. 点击事件：切书 + 跳页 */
      item.addEventListener('click', e => {
        if (!e.target.closest('.book-info')) return;
        const state = this.appState.getState();
        if (bm.bookId !== state.currentBookId) {
          this.selectBook(bm.bookId);      // 关键修复②
        }
        this.currentPageIndex = bm.page - 1;
        this.renderCurrentPage();
        this.hideSidebar();
      });

      /* 4. 右键菜单 */
      item.addEventListener('contextmenu', e => {
        e.preventDefault();
        this.showBookmarkMenu(e, idx);
      });
      list.appendChild(item);
    });
  }

  renameBookmark(idx) {
    const newName = prompt('请输入新书签名', this.bookmarks[idx].title);
    if (newName && newName.trim()) {
      this.bookmarks[idx].title = newName.trim();
      this.renderBookmarks();
      this.showMessage('已重命名');
    }
  }
  deleteBookmark(idx) {
    if (confirm('确定删除该书签？')) {
      this.bookmarks.splice(idx, 1);
      this.renderBookmarks();
      this.showMessage('已删除书签');
    }
  }
  showBookmarkMenu(e, idx) {
    const menu = document.getElementById('bookmarkMenu');
    menu.style.left = e.pageX + 'px';
    menu.style.top  = e.pageY + 'px';
    menu.style.display = 'block';
    const hide = () => { menu.style.display = 'none'; document.removeEventListener('click', hide); };
    setTimeout(() => document.addEventListener('click', hide), 0);
    menu.querySelector('[data-action="rename"]').onclick = () => this.renameBookmark(idx);
    menu.querySelector('[data-action="delete"]').onclick = () => this.deleteBookmark(idx);
  }

  toggleBookmark() {
    const state = this.appState.getState();
    const book = this.bookService.getBooks().find(b => b.id === state.currentBookId);
    if (!book) return;
    const idx = this.bookmarks.findIndex(b =>
      b.bookId === state.currentBookId && b.page === this.currentPageIndex + 1);
    if (idx === -1) {
      this.bookmarks.push({
        bookId: state.currentBookId,
        title: '',                 // 空标题会在 render 时自动补全
        page: this.currentPageIndex + 1,
        time: Date.now()
      });
      this.showMessage('已添加书签');
    } else {
      this.bookmarks.splice(idx, 1);
      this.showMessage('已删除书签');
    }
    this.renderBookmarks();
    document.querySelector('[data-target="mark"]').click();
  }

  // ===== 登录 =====
  checkAuth() {
    const user = this.userService.getCurrentUser();
    if (user) {
      this.appState.setState({ isLoggedIn: true, currentUser: user });
      this.showUserPanel(user);
    } else {
      this.showLoginModal();
    }
  }

  showLoginModal() {
    const modal = document.getElementById('authModal');
    modal.style.display = 'flex';
    this.bindAuthEvents(modal);
  }

  bindAuthEvents(modal) {
    modal.querySelectorAll('.auth-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        modal.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
        modal.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
        tab.classList.add('active');
        modal.querySelector(`.${tab.dataset.tab}-form`).classList.add('active');
      });
    });

    modal.querySelector('#loginForm').onsubmit = e => {
      e.preventDefault();
      const username = modal.querySelector('#loginUsername').value;
      const password = modal.querySelector('#loginPassword').value;
      const res = this.userService.login(username, password);
      this.showMessage(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        this.appState.setState({ isLoggedIn: true, currentUser: res.user });
        this.showUserPanel(res.user);
        modal.style.display = 'none';
      }
    };

    modal.querySelector('#registerForm').onsubmit = e => {
      e.preventDefault();
      const username = modal.querySelector('#registerUsername').value;
      const email = modal.querySelector('#registerEmail').value;
      const pwd = modal.querySelector('#registerPassword').value;
      const cpwd = modal.querySelector('#confirmPassword').value;
      if (pwd !== cpwd) return this.showMessage('两次密码不一致', 'error');
      const res = this.userService.register(username, email, pwd);
      this.showMessage(res.message, res.success ? 'success' : 'error');
      if (res.success) modal.querySelector('[data-tab="login"]').click();
    };
  }

  showUserPanel(user) {
    document.getElementById('userIcon').style.display = 'flex';
    document.getElementById('userName').textContent = user.username;
    document.getElementById('userAvatar').textContent = user.avatar;
    document.getElementById('logoutBtn').onclick = () => this.logout();
  }

  logout() {
    this.userService.logout();
    this.appState.setState({ isLoggedIn: false, currentUser: null });
    document.getElementById('userIcon').style.display = 'none';
    this.showLoginModal();
    this.showMessage('已退出登录');
  }

  // ===== 分页 & 渲染 =====
  splitBookToPages(content) {
    const chars = content.replace(/\r\n/g, '\n').split('');
    const pages = [];
    for (let i = 0; i < chars.length; i += this.pageSize) {
      pages.push(chars.slice(i, i + this.pageSize).join(''));
    }
    return pages.length ? pages : [''];
  }

  displayBookContent(content) {
    this.pages = this.splitBookToPages(content);
    this.currentPageIndex = 0;
    this.renderCurrentPage();
  }

  renderCurrentPage() {
    const pageText = this.pages[this.currentPageIndex] || '';
    this.elements.readerContent.innerHTML = `<pre style="white-space: pre-wrap; word-break: break-word; overflow: hidden;">${pageText}</pre>`;
    this.elements.currentPage.textContent = this.currentPageIndex + 1;
    this.elements.totalPages.textContent = this.pages.length;

    const progress = Math.round((this.currentPageIndex + 1) / this.pages.length * 100);
    this.elements.progressFill.style.width = `${progress}%`;
    this.elements.progressText.textContent = `${progress}%`;
    const remaining = this.pages.length - this.currentPageIndex - 1;
    const minutes = Math.ceil(remaining * 1.5);
    this.elements.timeRemaining.textContent = minutes < 60 ? `约${minutes}分钟` : `约${Math.floor(minutes / 60)}小时${minutes % 60}分钟`;

    const state = this.appState.getState();
    this.bookService.updateBookProgress(state.currentBookId, progress);
    this.renderBookList();
  }

  renderBookList() {
    const books = this.bookService.getBooks();
    const currentBookId = this.appState.getState().currentBookId;
    const list = this.elements.bookList;
    list.innerHTML = '';
    const importBtn = document.createElement('div');
    importBtn.className = 'book-item import-book react-component';
    importBtn.innerHTML = `<div class="book-cover"><i class="fas fa-plus"></i></div><div class="book-info"><div class="book-title">导入书籍</div><div class="book-author">点击导入TXT文件</div></div>`;
    importBtn.addEventListener('click', () => this.elements.fileInput.click());
    list.appendChild(importBtn);
    books.forEach(book => {
      const item = document.createElement('div');
      item.className = `book-item react-component ${book.id === currentBookId ? 'active' : ''}`;
      item.innerHTML = `
        <div class="book-cover">${book.cover}</div>
        <div class="book-info">
          <div class="book-title">${book.title}</div>
          <div class="book-author">${book.author}</div>
          <div class="book-progress">${book.progress}% 已读</div>
          <div class="progress-bar"><div class="progress-fill" style="width: ${book.progress}%"></div></div>
        </div>
        <button class="del-btn" title="删除书籍" data-id="${book.id}"><i class="fas fa-trash"></i></button>
      `;
      item.addEventListener('click', e => {
        if (e.target.closest('.del-btn')) { this.deleteBook(Number(e.target.closest('.del-btn').dataset.id)); return; }
        this.selectBook(book.id);
      });
      list.appendChild(item);
    });
    setTimeout(() => list.querySelectorAll('.react-component').forEach(el => el.classList.add('loaded')), 50);
  }

  deleteBook(bookId) {
    if (!confirm('确定要删除这本书吗？')) return;
    const state = this.appState.getState();
    const isCurrent = state.currentBookId === bookId;
    const success = this.bookService.deleteBook(bookId);
    if (!success) return;
    this.bookmarks = this.bookmarks.filter(bm => bm.bookId !== bookId);
    this.saveBookmarks();
    this.renderBookmarks();
    this.renderBookList();
    if (isCurrent) {
      this.appState.setState({ currentBookId: 1 });
      this.displayBookContent('欢迎使用 iReader\n\n请导入您自己的TXT书籍以获得更好的阅读体验。');
    }
    this.showMessage('已删除书籍');
  }

  selectBook(bookId) {
    this.appState.setState({ currentBookId: bookId });
    this.renderBookList();
    this.renderBookmarks();
    this.updatePageInfo();
    const book = this.bookService.getBooks().find(b => b.id === bookId);
    if (book && book.content) this.displayBookContent(book.content);
    else if (bookId === 1) this.displayBookContent('欢迎使用 iReader\n\n请导入您自己的TXT书籍以获得更好的阅读体验。');
    if (window.innerWidth <= 768) this.elements.sidebar.classList.add('hidden');
    this.elements.readerContent.classList.remove('fade-in');
    setTimeout(() => this.elements.readerContent.classList.add('fade-in'), 10);
    
  }

  // ******** 导入书籍：仅对 importBook 做 try-catch ********
  importBook(file) {
    const reader = new FileReader();
    reader.onload = e => {
      let newBook;
      try {
        const content = e.target.result;
        newBook = this.bookService.importBook(file, content);
      } catch (err) {
        this.showMessage('导入失败：' + err.message, 'error');
        return;
      }
      this.renderBookList();
      this.selectBook(newBook.id);
      this.hideSidebar();
      this.showMessage(`成功导入书籍：${newBook.title}`);
    };
    reader.onerror = () => this.showMessage('文件读取失败', 'error');
    reader.readAsText(file, 'UTF-8');
  }

  updatePageInfo() {
    // 统一在 renderCurrentPage 处理
  }

  setupEventListeners() {
    this.elements.toggleSidebar.addEventListener('click', () => this.toggleSidebar());
    this.elements.sidebarClose.addEventListener('click', () => this.hideSidebar());
    this.elements.settingsBtn.addEventListener('click', () => this.elements.settingsPanel.classList.add('open'));
    this.elements.closeSettings.addEventListener('click', () => this.elements.settingsPanel.classList.remove('open'));
    this.elements.addBookmarkBtn.addEventListener('click', () => this.toggleBookmark());

    // 翻页
    this.elements.prevPage.addEventListener('click', () => {
      if (this.currentPageIndex > 0) { this.currentPageIndex--; this.renderCurrentPage(); }
    });
    this.elements.nextPage.addEventListener('click', () => {
      if (this.currentPageIndex < this.pages.length - 1) { this.currentPageIndex++; this.renderCurrentPage(); }
    });

    // 字体/行高/边距/主题/文件/触摸
    this.elements.fontSizeSlider.addEventListener('input', e => {
      const size = parseInt(e.target.value);
      this.elements.readerContent.style.fontSize = `${size}px`;
      this.elements.fontSizeValue.textContent = `${size}px`;
      this.appState.setState({ fontSize: size });
    });
    this.elements.fontDecrease.addEventListener('click', () => {
      const size = Math.max(12, this.appState.getState().fontSize - 1);
      this.elements.fontSizeSlider.value = size;
      this.elements.fontSizeSlider.dispatchEvent(new Event('input'));
    });
    this.elements.fontIncrease.addEventListener('click', () => {
      const size = Math.min(24, this.appState.getState().fontSize + 1);
      this.elements.fontSizeSlider.value = size;
      this.elements.fontSizeSlider.dispatchEvent(new Event('input'));
    });
    this.elements.lineHeightSlider.addEventListener('input', e => {
      const height = parseFloat(e.target.value);
      this.elements.readerContent.style.lineHeight = height;
      this.elements.lineHeightValue.textContent = height.toFixed(1);
      this.appState.setState({ lineHeight: height });
    });
    this.elements.marginSlider.addEventListener('input', e => {
      const margin = parseInt(e.target.value);
      this.elements.readerContent.style.padding = `${margin}px`;
      this.elements.marginValue.textContent = `${margin}px`;
      this.appState.setState({ margin });
    });
    this.elements.themeOptions.forEach(opt => {
      opt.addEventListener('click', () => {
        this.elements.themeOptions.forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        this.applyTheme(opt.dataset.theme);
        this.appState.setState({ theme: opt.dataset.theme });
      });
    });
    this.elements.themeToggle.addEventListener('click', () => {
      const themes = ['light', 'dark', 'sepia'];
      const current = this.appState.getState().theme;
      const next = themes[(themes.indexOf(current) + 1) % themes.length];
      this.applyTheme(next);
      this.appState.setState({ theme: next });
      this.elements.themeOptions.forEach(o => o.classList.toggle('active', o.dataset.theme === next));
    });

    // 文件导入
    this.elements.fileInput.addEventListener('change', e => {
      const file = e.target.files[0];
      if (file && (file.type === 'text/plain' || file.name.endsWith('.txt'))) this.importBook(file);
      else this.showMessage('请选择TXT格式', 'error');
      e.target.value = '';
    });

    // 移动端触摸翻页
    if (UniAppPlatform.isMobile()) {
      let startX = 0;
      this.elements.readerContent.addEventListener('touchstart', e => startX = e.touches[0].clientX);
      this.elements.readerContent.addEventListener('touchend', e => {
        const endX = e.changedTouches[0].clientX;
        const diff = startX - endX;
        if (Math.abs(diff) > 50) diff > 0 ? this.elements.nextPage.click() : this.elements.prevPage.click();
      });
    }

    // 点击设置面板外部关闭
    document.addEventListener('click', e => {
      if (!this.elements.settingsPanel.contains(e.target) && !this.elements.settingsBtn.contains(e.target)) this.elements.settingsPanel.classList.remove('open');
    });

    // 面板切换
    document.querySelector('[data-target="mark"]').addEventListener('click', () => {
      document.querySelectorAll('.sidebar-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById('markPanel').classList.remove('hidden');
      document.querySelectorAll('.switch-btn').forEach(b => b.classList.remove('active'));
      document.querySelector('[data-target="mark"]').classList.add('active');
    });
    document.querySelector('[data-target="shelf"]').addEventListener('click', () => {
      document.querySelectorAll('.sidebar-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById('shelfPanel').classList.remove('hidden');
      document.querySelectorAll('.switch-btn').forEach(b => b.classList.remove('active'));
      document.querySelector('[data-target="shelf"]').classList.add('active');
    });
  }

  toggleSidebar() { this.elements.sidebar.classList.toggle('hidden'); }
  hideSidebar() { this.elements.sidebar.classList.add('hidden'); }
  applyTheme(theme) { document.body.className = `${theme}-theme`; }
  showMessage(msg, type = 'success') {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    div.textContent = msg;
    div.style.cssText = `position:fixed;top:20px;right:20px;background:${type === 'error' ? '#e74c3c' : '#2ecc71'};color:#fff;padding:12px 20px;border-radius:4px;z-index:1000;box-shadow:0 2px 10px rgba(0,0,0,.2)`;
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 3000);
  }
}

// ===== 启动 =====
document.addEventListener('DOMContentLoaded', () => new IReaderApp());
