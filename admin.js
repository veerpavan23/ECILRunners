const SUPABASE_URL = 'https://cvehhriirejuffbrowkr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN2ZWhocmlpcmVqdWZmYnJvd2tyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA2NjIzMDEsImV4cCI6MjEwNjIzODMwMX0.FKnvc0Xj66_VWRbeWOWChG7SSmjjPyxNyHNJmX0E8qA';

// Elements
const loginScreen = document.getElementById('login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const loginForm = document.getElementById('login-form');
const logoutBtn = document.getElementById('logout-btn');
const debugLogEl = document.getElementById('debug-log');

function setDebug(msg, isError = false) {
    console.log('[ADMIN_AUTH]', msg);
    if (debugLogEl) {
        const time = new Date().toLocaleTimeString();
        debugLogEl.innerHTML += `<div class="${isError ? 'text-red-600 font-bold' : 'text-gray-800'}">[${time}] ${msg}</div>`;
    }
}

const { createClient } = supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Known Admin Emails & User UUIDs as immediate fallback
const ADMIN_EMAILS = ['veer.pavan@gmail.com', 'sreedivya1901@gmail.com'];
const ADMIN_IDS = ['6e0b26ef-d6aa-4369-8eda-d89dce0bfd9e', '93400983-27da-49dd-a3ef-82cdb23f4e8e'];

// Helper to verify admin permissions
async function verifyIsAdmin(user) {
    if (!user) {
        setDebug("verifyIsAdmin: user is null/undefined", true);
        return false;
    }
    const userEmail = (user.email || user.user_metadata?.email || user.app_metadata?.email || '').toLowerCase().trim();
    setDebug(`Checking admin: ID=${user.id}, Email=${userEmail || 'none'}`);

    if (ADMIN_IDS.includes(user.id)) {
        setDebug(`Admin granted: Matched authorized admin UUID (${user.id})`);
        return true;
    }
    if (ADMIN_EMAILS.includes(userEmail)) {
        setDebug(`Admin granted: Matched authorized admin email (${userEmail})`);
        return true;
    }
    try {
        const { data: profile, error } = await supabaseClient.from('profiles').select('is_admin, super_admin').eq('id', user.id).maybeSingle();
        if (profile && (profile.is_admin === true || profile.super_admin === true)) {
            setDebug(`Admin granted: Database profile has is_admin=${profile.is_admin}`);
            return true;
        } else {
            setDebug(`Profile lookup result: ${JSON.stringify(profile)}, error: ${JSON.stringify(error)}`);
        }
    } catch (e) {
        setDebug(`Profile admin check exception: ${e.message}`, true);
    }
    return false;
}

// Auth logic
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const errorEl = document.getElementById('login-error');
    const submitBtn = loginForm.querySelector('button[type="submit"]') || loginForm.querySelector('button');
    
    errorEl.classList.add('hidden');
    const prevText = submitBtn.textContent;
    submitBtn.textContent = 'Verifying...';
    submitBtn.disabled = true;
    setDebug(`Attempting password sign in for ${email}...`);
    
    try {
        const { data: authData, error: authError } = await supabaseClient.auth.signInWithPassword({
            email: email,
            password: password,
        });
        
        if (authError) {
            setDebug(`Sign-in error: ${authError.message}`, true);
            errorEl.textContent = authError.message;
            errorEl.classList.remove('hidden');
            submitBtn.textContent = prevText;
            submitBtn.disabled = false;
            return;
        } 
        
        const isAdmin = await verifyIsAdmin(authData.user);
        if (!isAdmin) {
            setDebug("Access Denied: Not recognized as admin", true);
            await supabaseClient.auth.signOut();
            errorEl.textContent = "Access Denied: You are not an authorized administrator.";
            errorEl.classList.remove('hidden');
            submitBtn.textContent = prevText;
            submitBtn.disabled = false;
            return;
        }
        
        // Success!
        grantAdminAccess(authData.user);
    } catch (err) {
        setDebug(`Exception during login: ${err.message}`, true);
        errorEl.textContent = err.message || 'Login failed';
        errorEl.classList.remove('hidden');
    } finally {
        submitBtn.textContent = prevText;
        submitBtn.disabled = false;
    }
});

// Google Auth
window.handleGoogleLogin = async function() {
    const errorEl = document.getElementById('login-error');
    const googleBtn = document.getElementById('google-login-btn');
    if (errorEl) errorEl.classList.add('hidden');
    if (googleBtn) {
        googleBtn.disabled = true;
        googleBtn.classList.add('opacity-75');
    }

    const redirectUrl = window.location.origin + window.location.pathname;
    setDebug(`[handleGoogleLogin] Redirecting to Google OAuth (target: ${redirectUrl})...`);
    
    try {
        const { data, error } = await supabaseClient.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: redirectUrl
            }
        });
        if (error) throw error;
        if (data?.url) {
            setDebug(`OAuth URL resolved: ${data.url.substring(0, 50)}... Redirecting!`);
            window.location.href = data.url;
        }
    } catch (err) {
        setDebug(`OAuth trigger error: ${err.message}`, true);
        if (errorEl) {
            errorEl.textContent = err.message;
            errorEl.classList.remove('hidden');
        } else {
            alert(err.message);
        }
        if (googleBtn) {
            googleBtn.disabled = false;
            googleBtn.classList.remove('opacity-75');
        }
    }
};

const googleBtn = document.getElementById('google-login-btn');
if (googleBtn) {
    googleBtn.addEventListener('click', window.handleGoogleLogin);
}

// Logout handler
if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
        await supabaseClient.auth.signOut();
        window.location.reload();
    });
}

// Function to safely display dashboard when authorized
let isDashboardLoaded = false;
async function grantAdminAccess(user) {
    setDebug(`grantAdminAccess invoked for ${user?.email || user?.id}`);
    loginScreen.classList.add('hidden');
    dashboardScreen.classList.remove('hidden');

    const navEmail = document.getElementById('nav-admin-email');
    if (navEmail && user?.email) {
        navEmail.textContent = user.email;
    }
    const counterInput = document.getElementById('expo-counter-name');
    if (counterInput) {
        const savedCounter = localStorage.getItem('ecil_expo_counter_name');
        counterInput.value = savedCounter || (user?.email ? user.email.split('@')[0] : 'Counter 1');
        counterInput.addEventListener('input', () => {
            localStorage.setItem('ecil_expo_counter_name', counterInput.value.trim());
        });
    }

    if (!isDashboardLoaded) {
        isDashboardLoaded = true;
        loadDashboardData();
    }
}

// Check session on load & listen for auth changes (handles Google OAuth redirect)
async function checkSession() {
    setDebug("Running checkSession()...");
    try {
        const { data: { session }, error } = await supabaseClient.auth.getSession();
        if (error) setDebug(`getSession error: ${error.message}`, true);
        if (session && session.user) {
            setDebug(`Found active session for ${session.user.email || session.user.id}`);
            const isAdmin = await verifyIsAdmin(session.user);
            if (isAdmin) {
                grantAdminAccess(session.user);
            } else {
                const errorEl = document.getElementById('login-error');
                const msg = `Access Denied: Logged in as ${session.user.email || 'unknown'}, but this account is not an authorized administrator.`;
                setDebug(msg, true);
                errorEl.textContent = msg;
                errorEl.classList.remove('hidden');
            }
        } else {
            setDebug("No active session found on initial load.");
        }
    } catch (e) {
        setDebug(`checkSession exception: ${e.message}`, true);
    }
}
checkSession();

// Also listen for OAuth redirect hash changes / auth state transitions
supabaseClient.auth.onAuthStateChange(async (event, session) => {
    setDebug(`Auth event received: ${event}`);
    if (session && session.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION')) {
        const isAdmin = await verifyIsAdmin(session.user);
        if (isAdmin) {
            grantAdminAccess(session.user);
        } else {
            const errorEl = document.getElementById('login-error');
            const msg = `Access Denied: Logged in as ${session.user.email || 'unknown'}, but this account is not an authorized administrator.`;
            setDebug(msg, true);
            errorEl.textContent = msg;
            errorEl.classList.remove('hidden');
        }
    } else if (event === 'SIGNED_OUT') {
        dashboardScreen.classList.add('hidden');
        loginScreen.classList.remove('hidden');
        isDashboardLoaded = false;
    }
});




// Tab Switching
const tabs = document.querySelectorAll('[data-tab]');
const tabContents = document.querySelectorAll('.tab-content');

tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const targetTab = tab.dataset.tab;
        // Reset styles across mobile + desktop buttons
        tabs.forEach(t => {
            t.classList.remove('bg-orange-50', 'text-[#F97316]', 'bg-[#F97316]', 'text-white');
            if (t.parentElement && t.parentElement.classList.contains('overflow-x-auto')) {
                t.classList.add('bg-gray-100', 'text-gray-700');
            } else {
                t.classList.add('text-gray-600');
            }
        });
        tabContents.forEach(c => c.classList.add('hidden'));

        // Active style for matching tab buttons (mobile + desktop)
        document.querySelectorAll(`[data-tab="${targetTab}"]`).forEach(matchingBtn => {
            if (matchingBtn.parentElement && matchingBtn.parentElement.classList.contains('overflow-x-auto')) {
                matchingBtn.classList.remove('bg-gray-100', 'text-gray-700');
                matchingBtn.classList.add('bg-[#F97316]', 'text-white');
            } else {
                matchingBtn.classList.remove('text-gray-600');
                matchingBtn.classList.add('bg-orange-50', 'text-[#F97316]');
            }
        });

        const targetContent = document.getElementById('tab-' + targetTab);
        if (targetContent) targetContent.classList.remove('hidden');
    });
});

const loader = document.getElementById('admin-loader');

// Client-side image compression helper to prevent oversized uploads
async function compressImageForWeb(file, maxDimension = 1400, quality = 0.75) {
    if (!file || !file.type.startsWith('image/')) return file;
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                let { width, height } = img;
                if (width > maxDimension || height > maxDimension) {
                    if (width > height) {
                        height = Math.round((height * maxDimension) / width);
                        width = maxDimension;
                    } else {
                        width = Math.round((width * maxDimension) / height);
                        height = maxDimension;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                canvas.toBlob((blob) => {
                    if (blob && blob.size < file.size) {
                        resolve(new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), { type: 'image/jpeg' }));
                    } else {
                        resolve(file);
                    }
                }, 'image/jpeg', quality);
            };
            img.onerror = () => resolve(file);
            img.src = e.target.result;
        };
        reader.onerror = () => resolve(file);
        reader.readAsDataURL(file);
    });
}

// Reusable Image Uploader with automatic pre-upload compression
async function uploadImage(file) {
    if (!file) return null;
    const compressedFile = await compressImageForWeb(file);
    const fileExt = compressedFile.name.split('.').pop() || 'jpg';
    const fileName = Math.random().toString(36).substring(2) + '.' + fileExt;
    const { data, error } = await supabaseClient.storage.from('images').upload(fileName, compressedFile, {
        cacheControl: '31536000',
        contentType: compressedFile.type || 'image/jpeg'
    });
    if (error) throw error;
    const { data: publicUrlData } = supabaseClient.storage.from('images').getPublicUrl(fileName);
    return publicUrlData.publicUrl;
}

// EVENTS CRUD
document.getElementById('form-event').addEventListener('submit', async (e) => {
    e.preventDefault();
    loader.classList.remove('hidden');
    try {
        const file = document.getElementById('ev-image').files[0];
        const imageUrl = await uploadImage(file);
        
        const { error } = await supabaseClient.from('events').insert([{
            title: document.getElementById('ev-title').value,
            date: document.getElementById('ev-date').value,
            location: document.getElementById('ev-location').value,
            description: document.getElementById('ev-description').value,
            price: document.getElementById('ev-price').value,
            image_url: imageUrl
        }]);
        if (error) throw error;
        alert('Event added!');
        document.getElementById('form-event').reset();
        loadEvents();
    } catch (err) {
        alert(err.message);
    }
    loader.classList.add('hidden');
});

async function loadEvents() {
    const list = document.getElementById('list-events');
    const { data, error } = await supabaseClient.from('events').select('*').order('created_at', { ascending: false });
    if (error) { list.innerHTML = 'Error loading events.'; return; }
    list.innerHTML = data.map(ev => `
        <div class="flex items-center gap-4 p-3 border rounded">
            ${ev.image_url ? `<img src="${ev.image_url}" class="w-12 h-12 object-cover rounded">` : `<div class="w-12 h-12 bg-gray-200 rounded"></div>`}
            <div>
                <div class="font-bold">${ev.title}</div>
                <div class="text-sm text-gray-500">${ev.date} | ${ev.location}</div>
            </div>
            <button onclick="openEditEvent('${ev.id}')" class="text-blue-500 text-sm hover:underline mr-3">Edit</button><button onclick="deleteRecord('events', '${ev.id}')" class="ml-auto text-red-500 text-sm">Delete</button>
        </div>
    `).join('') || 'No events found.';
}

// MERCH CRUD
document.getElementById('form-merch').addEventListener('submit', async (e) => {
    e.preventDefault();
    loader.classList.remove('hidden');
    const statusEl = document.getElementById('mc-status');
    try {
        const files = document.getElementById('mc-images').files;
        statusEl.textContent = `Uploading 0 of ${files.length} images...`;
        
        let imageUrls = [];
        for (let i = 0; i < files.length; i++) {
            const url = await uploadImage(files[i]);
            imageUrls.push(url);
            statusEl.textContent = `Uploading ${i + 1} of ${files.length} images...`;
        }
        
        const { error } = await supabaseClient.from('merch').insert([{
            category: document.getElementById('mc-category').value,
            title: document.getElementById('mc-title').value,
            price: document.getElementById('mc-price').value,
            sizes: document.getElementById('mc-sizes').value,
            images: imageUrls,
            image_url: imageUrls[0] // fallback
        }]);
        if (error) throw error;
        alert('Merch added!');
        document.getElementById('form-merch').reset();
        statusEl.textContent = '';
        loadMerch();
    } catch (err) {
        alert('Error: ' + err.message);
        if (statusEl) statusEl.textContent = 'Upload failed.';
    }
    loader.classList.add('hidden');
});

async function loadMerch() {
    
    const list = document.getElementById('list-merch');
    const { data, error } = await supabaseClient.from('merch').select('*').order('created_at', { ascending: false });
    if (error) { list.innerHTML = 'Error loading merch.'; return; }
    
    // Extract unique categories and populate datalist
    const categories = [...new Set(data.map(item => item.category).filter(Boolean))];
    const datalist = document.getElementById('category-options');
    if (datalist) {
        datalist.innerHTML = categories.map(cat => `<option value="${cat}">`).join('');
    }

    list.innerHTML = data.map(mc => `
        <div class="flex items-center gap-4 p-3 border rounded">
            ${mc.images && mc.images.length > 0 ? `<img src="${mc.images[0]}" class="w-16 h-16 object-cover rounded border">` : (mc.image_url ? `<img src="${mc.image_url}" class="w-16 h-16 object-cover rounded border">` : `<div class="w-16 h-16 bg-gray-200 rounded"></div>`)}
            <div>
                <div class="font-bold flex items-center gap-2">
                    <span>${mc.title}</span> 
                    <span class="text-[#F97316]">${mc.price}</span>
                    <span class="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">Sold Out</span>
                </div>
                <div class="text-sm text-gray-500">Sizes: ${mc.sizes} | ${mc.images ? mc.images.length : 1} photos</div>
            </div>
            <button onclick="openEditMerch('${mc.id}')" class="text-blue-500 text-sm hover:underline mr-3">Edit</button><button onclick="deleteRecord('merch', '${mc.id}')" class="ml-auto text-red-500 text-sm hover:underline">Delete</button>
        </div>
    `).join('') || 'No merch found.';
}

// Global Delete
window.deleteRecord = async (table, id) => {
    if (!confirm('Are you sure you want to delete this?')) return;
    loader.classList.remove('hidden');
    await supabaseClient.from(table).delete().eq('id', id);
    if (table === 'events') loadEvents();
    if (table === 'merch') loadMerch();
    loader.classList.add('hidden');
};

// GALLERY CRUD
document.getElementById('form-gallery').addEventListener('submit', async (e) => {
    e.preventDefault();
    loader.classList.remove('hidden');
    const statusEl = document.getElementById('gl-status');
    try {
        const albumName = document.getElementById('gl-album').value;
        const files = document.getElementById('gl-images').files;
        
        statusEl.textContent = `Uploading 0 of ${files.length} photos...`;
        
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const imageUrl = await uploadImage(file);
            
            await supabaseClient.from('gallery').insert([{
                album_name: albumName,
                image_url: imageUrl
            }]);
            statusEl.textContent = `Uploading ${i + 1} of ${files.length} photos...`;
        }
        
        alert('All photos uploaded successfully!');
        document.getElementById('form-gallery').reset();
        statusEl.textContent = '';
        loadGallery();
    } catch (err) {
        alert('Error: ' + err.message);
        statusEl.textContent = 'Upload failed.';
    }
    loader.classList.add('hidden');
});

async function loadGallery() {
    const list = document.getElementById('list-gallery');
    const { data, error } = await supabaseClient.from('gallery').select('*').order('order_index', { ascending: true }).order('created_at', { ascending: false });
    if (error) { list.innerHTML = 'Error loading gallery.'; return; }
    
    // Group by album name
    const albums = {};
    data.forEach(photo => {
        if (!albums[photo.album_name]) albums[photo.album_name] = [];
        albums[photo.album_name].push(photo);
    });
    
    list.innerHTML = Object.keys(albums).map(albumName => `
        <div class="border border-gray-200 rounded-lg p-4 bg-gray-50/50">
            <div class="flex justify-between items-center mb-4">
                <h3 class="font-bold text-lg text-gray-800">${albumName} <span class="text-sm font-normal text-gray-500">(${albums[albumName].length} photos)</span></h3>
                <button onclick="openEditGallery('${albumName}')" class="text-blue-500 text-sm hover:underline font-medium mr-4">Edit Album</button><button onclick="deleteAlbum('${albumName}')" class="text-red-500 text-sm hover:underline font-medium">Delete Entire Album</button>
            </div>
            <div class="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                ${albums[albumName].map(photo => `
                    <div class="relative group aspect-square">
                        <img src="${photo.image_url}" class="w-full h-full object-cover rounded shadow-sm border border-gray-200">
                        <button onclick="deleteRecord('gallery', '${photo.id}')" class="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100 text-xs shadow-md transition-opacity">�</button>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('') || 'No albums found.';
}

window.deleteAlbum = async (albumName) => {
    if (!confirm(`Are you sure you want to delete ALL photos in "${albumName}"?`)) return;
    loader.classList.remove('hidden');
    await supabaseClient.from('gallery').delete().eq('album_name', albumName);
    loadGallery();
    loader.classList.add('hidden');
};

// Override original loadDashboardData to load our specific lists
function loadDashboardData() {
    loadBibExpoRunners();
    loadEvents();
    loadMerch();
    loadGallery();
    loadAttendanceEvents();
};




// GLOBALS FOR EDIT
let currentEditId = null;
let currentEditImages = [];

window.closeEditModal = () => {
    document.getElementById('edit-modal').classList.add('hidden');
    document.getElementById('edit-modal-content').innerHTML = '';
};

// EDIT EVENTS
window.openEditEvent = async (id) => {
    loader.classList.remove('hidden');
    const { data, error } = await supabaseClient.from('events').select('*').eq('id', id).single();
    loader.classList.add('hidden');
    if (error) return alert('Error fetching event');
    
    currentEditId = id;
    document.getElementById('edit-modal-title').textContent = 'Edit Event';
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-edit-event" class="space-y-4">
            <div><label class="block text-sm text-gray-600 mb-1">Event Title</label><input type="text" id="edit-ev-title" value="${data.title}" required class="w-full border rounded p-2"></div>
            <div><label class="block text-sm text-gray-600 mb-1">Date & Time</label><input type="text" id="edit-ev-date" value="${data.date}" required class="w-full border rounded p-2"></div>
            <div><label class="block text-sm text-gray-600 mb-1">Location</label><input type="text" id="edit-ev-location" value="${data.location}" required class="w-full border rounded p-2"></div>
            <div><label class="block text-sm text-gray-600 mb-1">Price</label><input type="text" id="edit-ev-price" value="${data.price || 'FREE'}" required class="w-full border rounded p-2"></div>
            <div class="col-span-2"><label class="block text-sm text-gray-600 mb-1">Description</label><textarea id="edit-ev-description" required class="w-full border rounded p-2" rows="2">${data.description || 'Join us for this amazing ECIL Runners event. See you at the starting line!'}</textarea></div>
            <div>
                <label class="block text-sm text-gray-600 mb-1">Current Image</label>
                <img src="${data.image_url}" class="w-32 h-32 object-cover rounded mb-2 border">
                <label class="block text-sm text-gray-600 mb-1">Upload New Image (Leave blank to keep current)</label>
                <input type="file" id="edit-ev-image" accept="image/*" class="w-full border rounded p-1">
            </div>
            <button type="submit" class="bg-[#F97316] text-white px-6 py-2 rounded font-bold w-full">Save Changes</button>
            <p id="edit-ev-status" class="text-sm text-gray-500 mt-2 text-center"></p>
        </form>
    `;
    document.getElementById('edit-modal').classList.remove('hidden');

    document.getElementById('form-edit-event').addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = document.getElementById('edit-ev-status');
        statusEl.textContent = 'Saving...';
        
        let imageUrl = data.image_url;
        const file = document.getElementById('edit-ev-image').files[0];
        if (file) {
            statusEl.textContent = 'Uploading new image...';
            imageUrl = await uploadImage(file);
        }
        
        await supabaseClient.from('events').update({
            title: document.getElementById('edit-ev-title').value,
            date: document.getElementById('edit-ev-date').value,
            location: document.getElementById('edit-ev-location').value,
            description: document.getElementById('edit-ev-description').value,
            price: document.getElementById('edit-ev-price').value,
            image_url: imageUrl
        }).eq('id', currentEditId);
        
        closeEditModal();
        loadEvents();
    });
};

// EDIT MERCHANDISE
window.renderEditMerchImages = () => {
    return currentEditImages.map((img, idx) => `
        <div class="flex items-center gap-4 mb-2 bg-gray-50 p-3 rounded border">
            <img src="${img}" class="w-16 h-16 object-cover rounded shadow-sm border border-gray-200">
            <div class="flex flex-col gap-1">
                ${idx > 0 ? `<button type="button" onclick="window.moveMerchImage(${idx}, -1)" class="text-xs bg-white border px-2 py-1 rounded hover:bg-gray-100 shadow-sm"><i class="fas fa-arrow-up"></i> Move Up</button>` : ''}
                ${idx < currentEditImages.length - 1 ? `<button type="button" onclick="window.moveMerchImage(${idx}, 1)" class="text-xs bg-white border px-2 py-1 rounded hover:bg-gray-100 shadow-sm"><i class="fas fa-arrow-down"></i> Move Down</button>` : ''}
            </div>
            <button type="button" onclick="window.deleteMerchImage(${idx})" class="ml-auto text-red-500 hover:text-red-700 bg-white border px-3 py-1 rounded shadow-sm"><i class="fas fa-trash"></i></button>
        </div>
    `).join('');
};

window.moveMerchImage = (idx, direction) => {
    const temp = currentEditImages[idx];
    currentEditImages[idx] = currentEditImages[idx + direction];
    currentEditImages[idx + direction] = temp;
    document.getElementById('edit-mc-images-container').innerHTML = window.renderEditMerchImages();
};

window.deleteMerchImage = (idx) => {
    if(currentEditImages.length === 1) return alert("Must have at least one image!");
    currentEditImages.splice(idx, 1);
    document.getElementById('edit-mc-images-container').innerHTML = window.renderEditMerchImages();
};

window.openEditMerch = async (id) => {
    loader.classList.remove('hidden');
    const { data, error } = await supabaseClient.from('merch').select('*').eq('id', id).single();
    loader.classList.add('hidden');
    if (error) return alert('Error fetching merch');
    
    currentEditId = id;
    currentEditImages = data.images || [data.image_url];
    
    document.getElementById('edit-modal-title').textContent = 'Edit Merchandise';
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-edit-merch" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
                <div><label class="block text-sm text-gray-600 mb-1">Category</label><input type="text" id="edit-mc-category" value="${data.category || ''}" list="category-options" required class="w-full border rounded p-2"></div>
                <div><label class="block text-sm text-gray-600 mb-1">Item Name</label><input type="text" id="edit-mc-title" value="${data.title}" required class="w-full border rounded p-2"></div>
                <div><label class="block text-sm text-gray-600 mb-1">Price</label><input type="text" id="edit-mc-price" value="${data.price}" required class="w-full border rounded p-2"></div>
                <div><label class="block text-sm text-gray-600 mb-1">Sizes Available</label><input type="text" id="edit-mc-sizes" value="${data.sizes}" required class="w-full border rounded p-2"></div>
            </div>
            
            <div class="mt-4 p-4 border rounded bg-gray-50/50">
                <label class="block text-sm font-bold text-gray-800 mb-3 uppercase tracking-wider">Manage Photos</label>
                <div id="edit-mc-images-container" class="mb-4">
                    ${window.renderEditMerchImages()}
                </div>
                <label class="block text-sm text-gray-600 mb-1 mt-4">Add More Photos</label>
                <input type="file" id="edit-mc-new-images" accept="image/*" multiple class="w-full border rounded p-2 bg-white">
            </div>
            
            <button type="submit" class="bg-[#F97316] text-white px-6 py-3 rounded-lg font-bold w-full mt-4 text-lg tracking-wide shadow-md hover:bg-orange-600 transition-colors">Save All Changes</button>
            <p id="edit-mc-status" class="text-sm text-gray-500 mt-2 text-center"></p>
        </form>
    `;
    
    document.getElementById('edit-modal').classList.remove('hidden');

    document.getElementById('form-edit-merch').addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = document.getElementById('edit-mc-status');
        statusEl.textContent = 'Saving...';
        
        const files = document.getElementById('edit-mc-new-images').files;
        if (files.length > 0) {
            statusEl.textContent = `Uploading ${files.length} new images...`;
            for (let i = 0; i < files.length; i++) {
                const url = await uploadImage(files[i]);
                currentEditImages.push(url);
            }
        }
        
        await supabaseClient.from('merch').update({
            category: document.getElementById('edit-mc-category').value,
            title: document.getElementById('edit-mc-title').value,
            price: document.getElementById('edit-mc-price').value,
            sizes: document.getElementById('edit-mc-sizes').value,
            images: currentEditImages,
            image_url: currentEditImages[0]
        }).eq('id', currentEditId);
        
        closeEditModal();
        loadMerch();
    });
};


// EDIT GALLERY
let currentEditAlbum = null;

window.renderEditGalleryImages = () => {
    return currentEditImages.map((photo, idx) => `
        <div class="flex items-center gap-4 mb-2 bg-gray-50 p-3 rounded border">
            <img src="${photo.image_url}" class="w-16 h-16 object-cover rounded shadow-sm border border-gray-200">
            <div class="flex flex-col gap-1">
                ${idx > 0 ? `<button type="button" onclick="window.moveGalleryImage(${idx}, -1)" class="text-xs bg-white border px-2 py-1 rounded hover:bg-gray-100 shadow-sm"><i class="fas fa-arrow-up"></i> Move Up</button>` : ''}
                ${idx < currentEditImages.length - 1 ? `<button type="button" onclick="window.moveGalleryImage(${idx}, 1)" class="text-xs bg-white border px-2 py-1 rounded hover:bg-gray-100 shadow-sm"><i class="fas fa-arrow-down"></i> Move Down</button>` : ''}
            </div>
            <button type="button" onclick="window.deleteGalleryImage(${idx})" class="ml-auto text-red-500 hover:text-red-700 bg-white border px-3 py-1 rounded shadow-sm"><i class="fas fa-trash"></i></button>
        </div>
    `).join('');
};

window.moveGalleryImage = (idx, direction) => {
    const temp = currentEditImages[idx];
    currentEditImages[idx] = currentEditImages[idx + direction];
    currentEditImages[idx + direction] = temp;
    document.getElementById('edit-gl-images-container').innerHTML = window.renderEditGalleryImages();
};

window.deleteGalleryImage = async (idx) => {
    if(!confirm('Delete this photo immediately?')) return;
    const photo = currentEditImages[idx];
    if(photo.id) {
        await supabaseClient.from('gallery').delete().eq('id', photo.id);
    }
    currentEditImages.splice(idx, 1);
    document.getElementById('edit-gl-images-container').innerHTML = window.renderEditGalleryImages();
    loadGallery();
};

window.openEditGallery = async (albumName) => {
    loader.classList.remove('hidden');
    const { data, error } = await supabaseClient.from('gallery').select('*').eq('album_name', albumName).order('order_index', { ascending: true }).order('created_at', { ascending: false });
    loader.classList.add('hidden');
    if (error) return alert('Error fetching gallery');
    
    currentEditAlbum = albumName;
    currentEditImages = data; // Array of objects {id, image_url, album_name}
    
    document.getElementById('edit-modal-title').textContent = `Edit Album: ${albumName}`;
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-edit-gallery" class="space-y-4">
            <div><label class="block text-sm text-gray-600 mb-1">Rename Album (Optional)</label><input type="text" id="edit-gl-album-name" value="${albumName}" required class="w-full border rounded p-2 text-lg font-bold"></div>
            
            <div class="mt-4 p-4 border rounded bg-gray-50/50 max-h-[40vh] overflow-y-auto">
                <label class="block text-sm font-bold text-gray-800 mb-3 uppercase tracking-wider">Rearrange Photos</label>
                <div id="edit-gl-images-container" class="mb-4">
                    ${window.renderEditGalleryImages()}
                </div>
            </div>
            
            <div class="mt-4 p-4 border rounded bg-gray-50/50">
                <label class="block text-sm font-bold text-gray-800 mb-2 uppercase tracking-wider">Add More Photos to this Album</label>
                <input type="file" id="edit-gl-new-images" accept="image/*" multiple class="w-full border rounded p-2 bg-white">
            </div>
            
            <button type="submit" class="bg-[#F97316] text-white px-6 py-3 rounded-lg font-bold w-full mt-4 text-lg tracking-wide shadow-md hover:bg-orange-600 transition-colors">Save & Update Order</button>
            <p id="edit-gl-status" class="text-sm text-gray-500 mt-2 text-center"></p>
        </form>
    `;
    
    document.getElementById('edit-modal').classList.remove('hidden');

    document.getElementById('form-edit-gallery').addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = document.getElementById('edit-gl-status');
        const newAlbumName = document.getElementById('edit-gl-album-name').value;
        statusEl.textContent = 'Saving changes...';
        
        // 1. Upload new photos if any
        const files = document.getElementById('edit-gl-new-images').files;
        if (files.length > 0) {
            statusEl.textContent = `Uploading ${files.length} new photos...`;
            for (let i = 0; i < files.length; i++) {
                const url = await uploadImage(files[i]);
                currentEditImages.push({ album_name: newAlbumName, image_url: url, isNew: true });
            }
        }
        
        // 2. Update order and rename
        statusEl.textContent = 'Updating photo arrangement...';
        for (let idx = 0; idx < currentEditImages.length; idx++) {
            const photo = currentEditImages[idx];
            if (photo.isNew) {
                await supabaseClient.from('gallery').insert([{
                    album_name: newAlbumName,
                    image_url: photo.image_url,
                    order_index: idx
                }]);
            } else {
                await supabaseClient.from('gallery').update({
                    order_index: idx,
                    album_name: newAlbumName
                }).eq('id', photo.id);
            }
            statusEl.textContent = `Updating photo arrangement... (${idx+1}/${currentEditImages.length})`;
        }
        
        closeEditModal();
        loadGallery();
    });
};










// --- ATTENDANCE MANAGEMENT ---
let adminEventsCache = [];

async function loadAttendanceEvents() {
    const select = document.getElementById('attendance-event-select');
    if (!select) return;
    const { data, error } = await supabaseClient.from('events').select('id, title, date').order('created_at', { ascending: false });
    adminEventsCache = data || [];
    
    let optionsHtml = '<option value="all">★ All Registered Runners</option>';
    
    // Find Run Jaathara 2026 event row if present
    const jaatharaEv = adminEventsCache.find(ev => ev.title && ev.title.toLowerCase().includes('run jaathara'));
    if (jaatharaEv) {
        optionsHtml += `<option value="${jaatharaEv.id}" selected>★ ${jaatharaEv.title} (${jaatharaEv.date})</option>`;
    }
    
    if (data) {
        optionsHtml += data.filter(ev => !jaatharaEv || ev.id !== jaatharaEv.id).map(ev => `<option value="${ev.id}">${ev.title} (${ev.date})</option>`).join('');
    }
    select.innerHTML = optionsHtml;

    // Auto-load registrations for Run Jaathara or All so the admin doesn't see a blank placeholder
    const defaultEventId = jaatharaEv ? jaatharaEv.id : 'all';
    select.value = defaultEventId;
    loadEventRegistrations(defaultEventId);
}

async function loadEventRegistrations(eventId) {
    const list = document.getElementById('attendance-list');
    if (!eventId) {
        list.innerHTML = '<p class="text-sm text-gray-500">Select an event above to see registered runners.</p>';
        return;
    }
    list.innerHTML = '<div class="p-4 text-center text-gray-500"><i class="fas fa-spinner fa-spin mr-2"></i> Loading registered runners...</div>';
    
    let { data, error } = await supabaseClient.from('event_registrations').select('*').order('created_at', { ascending: false });
    
    if (error) {
        console.error("Error fetching registrations:", error);
        list.innerHTML = `<div class="p-4 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
            <strong>Error loading registrations:</strong> ${error.message || JSON.stringify(error)}
        </div>`;
        return;
    }

    // Filter by selected event
    if (data && eventId !== 'all') {
        data = data.filter(r => r.event_id === eventId);
    }
    
    // Deduplicate registrations: allow multiple runners under same email/order,
    // deduplicating only exact duplicates for the same runner (by event + clean runner name/bib + email)
    const seenMap = new Map();
    const dedupedData = [];
    for (const reg of data) {
        // Extract plain runner name from user_name (handling __META__ or bracket format)
        let cleanName = (reg.user_name || '').split('__META__:')[0].split('[')[0].trim().toLowerCase();
        let bibName = '';
        if (reg.user_name && reg.user_name.includes('__META__:')) {
            try {
                const parsedMeta = JSON.parse(reg.user_name.split('__META__:')[1]);
                if (parsedMeta.name) cleanName = parsedMeta.name.trim().toLowerCase();
                if (parsedMeta.bib) bibName = parsedMeta.bib.trim().toLowerCase();
            } catch(e) {}
        }
        
        // Multi-runner unique key: allows different runners even if they share the same email
        const key = `${reg.event_id || 'no_event'}_${(reg.user_email || '').toLowerCase()}_${cleanName || reg.id}_${bibName}`;
        if (!seenMap.has(key)) {
            seenMap.set(key, reg);
            dedupedData.push(reg);
        } else {
            const existing = seenMap.get(key);
            const existingHasMeta = existing.user_name && (existing.user_name.includes('__META__:') || existing.user_name.includes('['));
            const currentHasMeta = reg.user_name && (reg.user_name.includes('__META__:') || reg.user_name.includes('['));
            if (!existingHasMeta && currentHasMeta) {
                const idx = dedupedData.indexOf(existing);
                if (idx !== -1) {
                    dedupedData[idx] = reg;
                    seenMap.set(key, reg);
                }
            }
        }
    }
    data = dedupedData;
    
    if (data.length === 0) {
        list.innerHTML = '<p class="text-sm text-gray-500 p-4 bg-gray-50 rounded-lg border border-gray-200">No one has registered for this event yet.</p>';
        return;
    }
    
    const totalRegistered = data.length;
    const totalAttended = data.filter(r => r.status === 'attended').length;

    // Cache registrations so the edit modal can instantly populate
    window.allRegistrationsCache = window.allRegistrationsCache || new Map();
    window.allRegistrationsCache.clear();
    
    let html = `
        <div class="flex flex-wrap gap-4 mb-6">
            <div class="bg-gray-50 px-4 py-3 rounded-xl border border-gray-200 flex-1 min-w-[140px]">
                <span class="text-xs text-gray-500 uppercase tracking-widest font-bold block">Total Registered</span>
                <span class="text-3xl font-bold text-gray-900">${totalRegistered}</span>
            </div>
            <div class="bg-orange-50 px-4 py-3 rounded-xl border border-orange-100 flex-1 min-w-[140px]">
                <span class="text-xs text-[#F97316] uppercase tracking-widest font-bold block">Total Attended</span>
                <span class="text-3xl font-bold text-[#F97316]">${totalAttended}</span>
            </div>
        </div>

        <div class="overflow-x-auto rounded-xl border border-gray-200 shadow-sm bg-white">
            <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-gray-100/80 text-gray-700 uppercase font-semibold border-b border-gray-200">
                    <tr>
                        <th class="p-3">Runner Name</th>
                        <th class="p-3">Gender / DOB</th>
                        <th class="p-3">Race Category</th>
                        <th class="p-3">Bib Name</th>
                        <th class="p-3">T-Shirt</th>
                        <th class="p-3">Blood Group</th>
                        <th class="p-3">Health Issues</th>
                        <th class="p-3">Emergency Contact</th>
                        <th class="p-3">Running Group</th>
                        <th class="p-3">Email &amp; Mobile</th>
                        <th class="p-3">Status</th>
                        <th class="p-3 text-center">Actions</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 text-gray-700">
    `;

    html += data.map(reg => {
        let runnerName = reg.user_name || 'Participant';
        let gender = '-';
        let category = 'Run Jaathara 2026';
        let bib = '-';
        let tshirt = '-';
        let blood = '-';
        let health = '-';
        let emergencyPerson = '-';
        let emergencyPhone = '-';
        let dob = '-';
        let group = 'ECIL Runners';
        let email = reg.user_email || '-';
        let phone = '-';
        let regNo = '-';

        // 1. Check if full JSON metadata is embedded in user_name
        if (reg.user_name && reg.user_name.includes('__META__:')) {
            try {
                const jsonStr = reg.user_name.split('__META__:')[1];
                const meta = JSON.parse(jsonStr);
                runnerName = meta.name || runnerName;
                gender = meta.gender || gender;
                category = meta.category || category;
                bib = meta.bib || bib;
                tshirt = meta.tshirt || tshirt;
                blood = meta.blood || blood;
                health = meta.health || health;
                emergencyPerson = meta.emergencyPerson || emergencyPerson;
                emergencyPhone = meta.emergencyPhone || emergencyPhone;
                dob = meta.dob || dob;
                group = meta.group || group;
                phone = meta.phone || phone;
                regNo = meta.regNo || regNo;
            } catch(e) {}
        }
        // 2. Also handle legacy bracketed format: "Veer • [Cat: 21.1K TIMED RUN | Bib: Veer ...]" or "Veer [Cat: ...]"
        if (reg.user_name && (reg.user_name.includes('[') || reg.user_name.includes('•'))) {
            const parts = reg.user_name.split(/[\u2022\u2023\u25E6\u2043\u2219•\[]/);
            if (parts.length > 0 && parts[0].trim()) {
                runnerName = parts[0].trim();
            }
            const tagStr = reg.user_name;
            const catMatch = tagStr.match(/Cat:\s*([^|\]]+)/i);
            const bibMatch = tagStr.match(/Bib:\s*([^|\]]+)/i);
            const tshirtMatch = tagStr.match(/T-Shirt:\s*([^|\]]+)/i);
            const bloodMatch = tagStr.match(/Blood:\s*([^|\]]+)/i);
            const phoneMatch = tagStr.match(/Ph(?:one)?:\s*([^|\]]+)/i);
            const emergPersonMatch = tagStr.match(/Emerg(?:ency)?(?:\s*Person)?:\s*([^|\]]+)/i);
            const emergPhoneMatch = tagStr.match(/Emerg(?:ency)?\s*Ph(?:one)?:\s*([^|\]]+)/i);

            if (catMatch && catMatch[1].trim()) category = catMatch[1].trim();
            if (bibMatch && bibMatch[1].trim()) bib = bibMatch[1].trim();
            if (tshirtMatch && tshirtMatch[1].trim()) tshirt = tshirtMatch[1].trim();
            if (bloodMatch && bloodMatch[1].trim()) blood = bloodMatch[1].trim();
            if (phoneMatch && phoneMatch[1].trim()) phone = phoneMatch[1].trim();
            if (emergPersonMatch && emergPersonMatch[1].trim()) emergencyPerson = emergPersonMatch[1].trim();
            if (emergPhoneMatch && emergPhoneMatch[1].trim()) emergencyPhone = emergPhoneMatch[1].trim();
        }

        // Final sanitation: clean any trailing bracket or metadata artifacts from runnerName
        if (runnerName.includes('__META__:')) {
            runnerName = runnerName.split('__META__:')[0].trim();
        }
        runnerName = runnerName.replace(/[\u2022\u2023\u25E6\u2043\u2219•\[].*$/, '').trim();
        if (!runnerName || runnerName === 'Participant') {
            runnerName = bib !== '-' ? bib : (reg.user_email ? reg.user_email.split('@')[0] : 'Participant');
        }

        // Save into global cache for rapid editing
        window.allRegistrationsCache.set(reg.id, {
            id: reg.id,
            eventId: reg.event_id || eventId,
            runnerName,
            gender,
            category,
            bib,
            tshirt,
            blood,
            health,
            emergencyPerson,
            emergencyPhone,
            dob,
            group,
            email,
            phone,
            regNo
        });

        const isAttended = reg.status === 'attended';
        const statusBadge = isAttended 
            ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-700 uppercase"><i class="fas fa-check-circle mr-1"></i> Attended</span>'
            : '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-[#F97316] uppercase"><i class="fas fa-clock mr-1"></i> Registered</span>';

        const displayBlood = (blood && blood !== '-') 
            ? `<span class="bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-bold text-[10px]">${blood}</span>`
            : `<span class="text-gray-400 font-normal">—</span>`;

        const displayTshirt = (tshirt && tshirt !== '-') 
            ? `<span class="bg-gray-100 text-gray-800 px-2 py-0.5 rounded font-bold text-[11px]">${tshirt}</span>`
            : `<span class="text-gray-400 font-normal">—</span>`;

        const displayHealth = (health && health !== '-') 
            ? `<span class="text-gray-700">${health}</span>`
            : `<span class="text-gray-400 font-normal">—</span>`;

        const displayEmergency = (emergencyPerson && emergencyPerson !== '-')
            ? `<div class="font-medium text-gray-800">${emergencyPerson}</div><div class="text-gray-500 font-mono text-[11px]">${emergencyPhone !== '-' ? emergencyPhone : ''}</div>`
            : `<span class="text-gray-400 font-normal">—</span>`;

        const displayGenderDob = (gender !== '-' || dob !== '-')
            ? `<span class="font-medium text-gray-800">${gender !== '-' ? gender : ''}</span><span class="text-gray-400 block text-[11px]">${dob !== '-' ? dob : ''}</span>`
            : `<span class="text-gray-400 font-normal">—</span>`;

        return `
            <tr class="hover:bg-gray-50/70 transition-colors">
                <td class="p-3 font-bold text-gray-900 whitespace-nowrap">${runnerName}</td>
                <td class="p-3 whitespace-nowrap">${displayGenderDob}</td>
                <td class="p-3 font-bold text-[#F97316] whitespace-nowrap">${category}</td>
                <td class="p-3 font-semibold text-gray-800 whitespace-nowrap font-mono">${bib}</td>
                <td class="p-3 whitespace-nowrap">${displayTshirt}</td>
                <td class="p-3 whitespace-nowrap">${displayBlood}</td>
                <td class="p-3 whitespace-nowrap">${displayHealth}</td>
                <td class="p-3 whitespace-nowrap">${displayEmergency}</td>
                <td class="p-3 font-semibold text-gray-700 whitespace-nowrap">${group}</td>
                <td class="p-3 whitespace-nowrap">
                    <div class="font-medium text-gray-800">${email}</div>
                    <div class="text-gray-500 font-mono text-[11px]">${phone}</div>
                </td>
                <td class="p-3 whitespace-nowrap">${statusBadge}</td>
                <td class="p-3 text-center whitespace-nowrap">
                    <div class="flex items-center justify-center gap-2">
                        <button onclick="openEditRunnerModal('${reg.id}', '${eventId}')" class="bg-white border border-gray-300 hover:border-[#F97316] hover:text-[#F97316] text-gray-700 px-2.5 py-1.5 rounded-lg font-bold text-xs transition-all shadow-sm cursor-pointer flex items-center gap-1.5" title="Edit Participant Details">
                            <i class="fas fa-edit text-orange-500"></i>
                            <span>Edit</span>
                        </button>
                        <button onclick="toggleAttendance('${reg.id}', '${eventId}', '${reg.status}')" class="${isAttended ? 'bg-green-500 hover:bg-red-500 text-white' : 'bg-gray-100 hover:bg-green-500 hover:text-white text-gray-600'} px-2.5 py-1.5 rounded-lg font-bold text-xs transition-all shadow-sm cursor-pointer flex items-center gap-1.5" title="${isAttended ? 'Click to Unmark (Set to Registered)' : 'Click to Mark Attended'}">
                            <i class="fas ${isAttended ? 'fa-check' : 'fa-user-check'}"></i>
                            <span>${isAttended ? 'Attended' : 'Mark Present'}</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    html += `
                </tbody>
            </table>
        </div>
    `;

    list.innerHTML = html;
}

// Two-way toggle attendance: can mark attended or unmark back to registered
async function toggleAttendance(regId, eventId, currentStatus) {
    const newStatus = (currentStatus === 'attended') ? 'registered' : 'attended';
    const { error } = await supabaseClient.from('event_registrations').update({ status: newStatus }).eq('id', regId);
    if (!error) {
        loadEventRegistrations(eventId);
    } else {
        alert('Failed to update attendance status: ' + error.message);
    }
}

// Open Edit Runner Modal to review or fill missing details directly in database
window.openEditRunnerModal = function(regId, eventId) {
    const runner = window.allRegistrationsCache ? window.allRegistrationsCache.get(regId) : null;
    if (!runner) return alert('Unable to locate runner details.');

    document.getElementById('edit-modal-title').textContent = `Edit Runner: ${runner.runnerName}`;
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-edit-runner" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Runner Name</label>
                    <input type="text" id="edit-rn-name" value="${runner.runnerName !== '-' ? runner.runnerName : ''}" required class="w-full border rounded-lg p-2 text-sm font-semibold">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Email Address</label>
                    <input type="email" id="edit-rn-email" value="${runner.email !== '-' ? runner.email : ''}" required class="w-full border rounded-lg p-2 text-sm font-semibold">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Mobile Number</label>
                    <input type="text" id="edit-rn-phone" value="${runner.phone !== '-' ? runner.phone : ''}" class="w-full border rounded-lg p-2 text-sm font-mono">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Race Category</label>
                    <input type="text" id="edit-rn-category" value="${runner.category !== '-' ? runner.category : 'Run Jaathara 2026'}" class="w-full border rounded-lg p-2 text-sm font-semibold text-orange-600">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Bib Name / Number</label>
                    <input type="text" id="edit-rn-bib" value="${runner.bib !== '-' ? runner.bib : ''}" class="w-full border rounded-lg p-2 text-sm font-mono">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">T-Shirt Size</label>
                    <select id="edit-rn-tshirt" class="w-full border rounded-lg p-2 text-sm font-semibold">
                        <option value="-" ${runner.tshirt === '-' ? 'selected' : ''}>Not Specified (—)</option>
                        <option value="XS" ${runner.tshirt === 'XS' ? 'selected' : ''}>XS (Chest 36")</option>
                        <option value="S" ${runner.tshirt === 'S' ? 'selected' : ''}>S (Chest 38")</option>
                        <option value="M" ${runner.tshirt === 'M' ? 'selected' : ''}>M (Chest 40")</option>
                        <option value="L" ${runner.tshirt === 'L' ? 'selected' : ''}>L (Chest 42")</option>
                        <option value="XL" ${runner.tshirt === 'XL' ? 'selected' : ''}>XL (Chest 44")</option>
                        <option value="XXL" ${runner.tshirt === 'XXL' ? 'selected' : ''}>XXL (Chest 46")</option>
                        <option value="3XL" ${runner.tshirt === '3XL' ? 'selected' : ''}>3XL (Chest 48")</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Blood Group</label>
                    <select id="edit-rn-blood" class="w-full border rounded-lg p-2 text-sm font-semibold">
                        <option value="-" ${runner.blood === '-' ? 'selected' : ''}>Not Specified (—)</option>
                        <option value="A +ve" ${runner.blood === 'A +ve' || runner.blood === 'A+' ? 'selected' : ''}>A +ve</option>
                        <option value="A -ve" ${runner.blood === 'A -ve' || runner.blood === 'A-' ? 'selected' : ''}>A -ve</option>
                        <option value="B +ve" ${runner.blood === 'B +ve' || runner.blood === 'B+' ? 'selected' : ''}>B +ve</option>
                        <option value="B -ve" ${runner.blood === 'B -ve' || runner.blood === 'B-' ? 'selected' : ''}>B -ve</option>
                        <option value="O +ve" ${runner.blood === 'O +ve' || runner.blood === 'O+' ? 'selected' : ''}>O +ve</option>
                        <option value="O -ve" ${runner.blood === 'O -ve' || runner.blood === 'O-' ? 'selected' : ''}>O -ve</option>
                        <option value="AB +ve" ${runner.blood === 'AB +ve' || runner.blood === 'AB+' ? 'selected' : ''}>AB +ve</option>
                        <option value="AB -ve" ${runner.blood === 'AB -ve' || runner.blood === 'AB-' ? 'selected' : ''}>AB -ve</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Gender</label>
                    <select id="edit-rn-gender" class="w-full border rounded-lg p-2 text-sm font-semibold">
                        <option value="-" ${runner.gender === '-' ? 'selected' : ''}>Not Specified</option>
                        <option value="Male" ${runner.gender === 'Male' ? 'selected' : ''}>Male</option>
                        <option value="Female" ${runner.gender === 'Female' ? 'selected' : ''}>Female</option>
                        <option value="Other" ${runner.gender === 'Other' ? 'selected' : ''}>Other</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Date of Birth</label>
                    <input type="text" id="edit-rn-dob" value="${runner.dob !== '-' ? runner.dob : ''}" placeholder="DD/MM/YYYY" class="w-full border rounded-lg p-2 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Running Group</label>
                    <input type="text" id="edit-rn-group" value="${runner.group !== '-' ? runner.group : 'ECIL Runners'}" class="w-full border rounded-lg p-2 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Emergency Contact Person</label>
                    <input type="text" id="edit-rn-emerg-person" value="${runner.emergencyPerson !== '-' ? runner.emergencyPerson : ''}" placeholder="Contact Person Name" class="w-full border rounded-lg p-2 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">Emergency Mobile Number</label>
                    <input type="text" id="edit-rn-emerg-phone" value="${runner.emergencyPhone !== '-' ? runner.emergencyPhone : ''}" placeholder="10-digit mobile" class="w-full border rounded-lg p-2 text-sm font-mono">
                </div>
                <div class="sm:col-span-2">
                    <label class="block text-xs font-bold text-gray-700 uppercase mb-1">History of Health Issues</label>
                    <input type="text" id="edit-rn-health" value="${runner.health !== '-' ? runner.health : ''}" placeholder="None or list any conditions" class="w-full border rounded-lg p-2 text-sm">
                </div>
            </div>

            <button type="submit" id="btn-save-runner" class="bg-[#F97316] text-white px-6 py-3 rounded-xl font-bold w-full mt-4 text-sm tracking-wide shadow-md hover:bg-orange-600 transition-colors flex items-center justify-center gap-2">
                <i class="fas fa-save"></i> Save Runner Details
            </button>
            <p id="edit-rn-status" class="text-xs text-gray-500 mt-1 text-center"></p>
        </form>
    `;

    document.getElementById('edit-modal').classList.remove('hidden');

    document.getElementById('form-edit-runner').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btn-save-runner');
        const statusEl = document.getElementById('edit-rn-status');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
        statusEl.className = 'text-xs text-gray-500 mt-1 text-center';
        statusEl.textContent = 'Saving details to database...';

        const updatedMeta = {
            name: document.getElementById('edit-rn-name').value.trim(),
            gender: document.getElementById('edit-rn-gender').value,
            category: document.getElementById('edit-rn-category').value.trim(),
            bib: document.getElementById('edit-rn-bib').value.trim(),
            tshirt: document.getElementById('edit-rn-tshirt').value,
            blood: document.getElementById('edit-rn-blood').value,
            health: document.getElementById('edit-rn-health').value.trim() || '-',
            emergencyPerson: document.getElementById('edit-rn-emerg-person').value.trim() || '-',
            emergencyPhone: document.getElementById('edit-rn-emerg-phone').value.trim() || '-',
            dob: document.getElementById('edit-rn-dob').value.trim() || '-',
            group: document.getElementById('edit-rn-group').value.trim() || 'ECIL Runners',
            phone: document.getElementById('edit-rn-phone').value.trim() || '-',
            regNo: runner.regNo || '-'
        };

        const newEmail = document.getElementById('edit-rn-email').value.trim();
        const richUserName = `${updatedMeta.name} __META__:${JSON.stringify(updatedMeta)}`;

        const { error } = await supabaseClient.from('event_registrations').update({
            user_name: richUserName,
            user_email: newEmail
        }).eq('id', regId);

        if (error) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-save"></i> Save Runner Details';
            statusEl.className = 'text-xs text-red-600 mt-1 text-center font-bold';
            statusEl.textContent = 'Error updating runner: ' + error.message;
            return;
        }

        closeEditModal();
        loadEventRegistrations(eventId);
    });
};

// Hook into tab switching to load events
document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (btn.dataset.tab === 'bib-expo' && !bibExpoLoadedOnce) loadBibExpoRunners();
        if (btn.dataset.tab === 'attendance') loadAttendanceEvents();
        if (btn.dataset.tab === 'users') loadUsers();
    });
});





// --- USER MANAGEMENT ---
async function loadUsers() {
    const tbody = document.getElementById('users-list-body');
    const countBadge = document.getElementById('users-total-count');
    if (!tbody) return;
    
    tbody.innerHTML = '<tr><td colspan="3" class="text-center py-4"><i class="fas fa-spinner fa-spin mr-2"></i> Loading users...</td></tr>';
    
    // Check if the current user is a super_admin
    const { data: sessionData } = await supabaseClient.auth.getSession();
    let isSuperAdmin = false;
    if (sessionData?.session?.user) {
        const { data: currentProfile } = await supabaseClient.from('profiles').select('super_admin').eq('id', sessionData.session.user.id).single();
        isSuperAdmin = currentProfile?.super_admin === true;
    }

    const { data, error, count } = await supabaseClient
        .from('profiles')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });
        
    if (error) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-center py-4 text-red-500">Error loading users.</td></tr>';
        return;
    }
    
    if (countBadge) countBadge.textContent = `Total: ${count}`;
    
    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-center py-4">No users found.</td></tr>';
        return;
    }
    
    tbody.innerHTML = data.map(user => {
        const date = new Date(user.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
        const isAdmin = user.is_admin === true;
        const disableToggle = !isSuperAdmin;
        
        return `
            <tr class="bg-white border-b hover:bg-gray-50">
                <td class="px-6 py-4 font-bold text-gray-900">
                    ${user.full_name || 'Unknown'}
                    ${user.super_admin ? '<span class="ml-2 bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-widest">Super Admin</span>' : ''}
                </td>
                <td class="px-6 py-4">${user.email || 'N/A'}</td>
                <td class="px-6 py-4 font-mono text-xs text-gray-400">${date}</td>
                <td class="px-6 py-4">
                    <label class="inline-flex items-center ${disableToggle ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}">
                        <input type="checkbox" onchange="toggleAdmin('${user.id}', this.checked)" class="sr-only peer" ${isAdmin ? 'checked' : ''} ${disableToggle ? 'disabled' : ''}>
                        <div class="relative w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#F97316]"></div>
                        <span class="ms-3 text-xs font-bold text-gray-500">${isAdmin ? 'ADMIN' : 'User'}</span>
                    </label>
                </td>
            </tr>
        `;
    }).join('');
}
async function toggleAdmin(userId, makeAdmin) {
    const { error } = await supabaseClient.from('profiles').update({ is_admin: makeAdmin }).eq('id', userId);
    if (error) {
        alert("Error updating permissions. Do you have permission?");
        loadUsers(); 
    } else {
        loadUsers(); 
    }
}

// ==========================================
// BIB EXPO DESK MODULE (CLIENT-SIDE PARSE + REALTIME MULTI-COUNTER)
// ==========================================
let bibExpoRunners = [];
let bibExpoLoadedOnce = false;
let bibExpoStatusFilter = 'all';
let bibExpoDisplayLimit = 100;
let bibExpoRealtimeChannel = null;
let parsedBibImportRows = [];
let bibExpoToastTimer = null;

const BIB_SETUP_SQL = `-- ============================================================
-- ECIL Runners: BIB Expo Desk & Simultaneous Collection Setup
-- Run this once in Supabase Dashboard -> SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS public.bib_expo_runners (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    bib_number TEXT UNIQUE NOT NULL,
    regn_ref TEXT,
    registration_date TEXT,
    first_name TEXT,
    last_name TEXT,
    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    gender TEXT,
    dob TEXT,
    race TEXT NOT NULL DEFAULT '5K FUN RUN',
    bib_name TEXT,
    tshirt_size TEXT,
    blood_group TEXT,
    emergency_contact_name TEXT,
    emergency_phone TEXT,
    running_group TEXT,
    total_paid TEXT,
    discount_amount TEXT,
    coupon_code TEXT,
    bib_collected BOOLEAN NOT NULL DEFAULT FALSE,
    bib_collected_at TIMESTAMPTZ,
    bib_collected_by TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bib_expo_bib_number ON public.bib_expo_runners (bib_number);
CREATE INDEX IF NOT EXISTS idx_bib_expo_phone ON public.bib_expo_runners (phone);
CREATE INDEX IF NOT EXISTS idx_bib_expo_race ON public.bib_expo_runners (race);
CREATE INDEX IF NOT EXISTS idx_bib_expo_collected ON public.bib_expo_runners (bib_collected);

ALTER TABLE public.bib_expo_runners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins full access to bib_expo_runners" ON public.bib_expo_runners;

CREATE POLICY "Admins full access to bib_expo_runners"
ON public.bib_expo_runners
FOR ALL
TO authenticated
USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN ('veer.pavan@gmail.com', 'sreedivya1901@gmail.com')
    OR EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (is_admin = true OR super_admin = true)
    )
)
WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN ('veer.pavan@gmail.com', 'sreedivya1901@gmail.com')
    OR EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (is_admin = true OR super_admin = true)
    )
);

GRANT ALL ON public.bib_expo_runners TO authenticated;
GRANT ALL ON public.bib_expo_runners TO service_role;

ALTER TABLE public.bib_expo_runners REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'bib_expo_runners'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.bib_expo_runners;
    END IF;
END $$;`;

function escapeBibHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getExpoCounterName() {
    const input = document.getElementById('expo-counter-name');
    const val = input ? input.value.trim() : '';
    if (val) return val;
    const saved = localStorage.getItem('ecil_expo_counter_name');
    if (saved) return saved;
    const emailEl = document.getElementById('nav-admin-email');
    if (emailEl && emailEl.textContent) return emailEl.textContent.split('@')[0];
    return 'Expo Counter';
}

function showBibSyncToast(msg, isError = false) {
    const toast = document.getElementById('bib-sync-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.className = `text-xs font-bold ${isError ? 'text-red-600' : 'text-green-700'}`;
    if (bibExpoToastTimer) clearTimeout(bibExpoToastTimer);
    bibExpoToastTimer = setTimeout(() => {
        toast.textContent = '';
    }, 5000);
}

async function copyBibSetupSQL() {
    try {
        await navigator.clipboard.writeText(BIB_SETUP_SQL);
        alert('Setup SQL copied to clipboard!\n\nOpen Supabase Dashboard -> SQL Editor -> New Query, paste and click Run, then click Refresh here.');
    } catch (err) {
        console.error('Clipboard copy failed:', err);
        prompt('Copy this SQL and run it in Supabase Dashboard -> SQL Editor:', BIB_SETUP_SQL);
    }
}

async function loadBibExpoRunners() {
    const listEl = document.getElementById('bib-expo-list');
    const noticeEl = document.getElementById('bib-expo-setup-notice');
    if (listEl && !bibExpoLoadedOnce) {
        listEl.innerHTML = `<div class="bg-white rounded-2xl border border-gray-200 p-10 text-center text-gray-500 text-sm"><i class="fas fa-spinner fa-spin mr-2"></i> Loading BIB Expo roster...</div>`;
    }

    try {
        let allRows = [];
        let from = 0;
        const pageSize = 1000;

        while (true) {
            const { data, error } = await supabaseClient
                .from('bib_expo_runners')
                .select('*')
                .order('bib_number', { ascending: true })
                .range(from, from + pageSize - 1);

            if (error) {
                const msg = (error.message || '').toLowerCase();
                if (error.code === '42P01' || error.code === 'PGRST205' || msg.includes('does not exist') || msg.includes('could not find the table')) {
                    if (noticeEl) noticeEl.classList.remove('hidden');
                    if (listEl) {
                        listEl.innerHTML = `
                            <div class="bg-white rounded-2xl border border-amber-200 p-8 text-center space-y-3">
                                <i class="fas fa-database text-3xl text-amber-500"></i>
                                <h3 class="text-lg font-bold text-gray-900">Database Table Not Created Yet</h3>
                                <p class="text-sm text-gray-600 max-w-lg mx-auto">Click <strong>Copy Setup SQL</strong> above, paste it in your Supabase SQL Editor, click <strong>Run</strong>, and then press <strong>Refresh</strong>.</p>
                            </div>
                        `;
                    }
                    return;
                }
                throw error;
            }

            if (data && data.length > 0) {
                allRows = allRows.concat(data);
            }
            if (!data || data.length < pageSize) break;
            from += pageSize;
        }

        if (noticeEl) noticeEl.classList.add('hidden');
        allRows.sort((a, b) => String(a.bib_number || '').localeCompare(String(b.bib_number || ''), undefined, { numeric: true, sensitivity: 'base' }));
        bibExpoRunners = allRows;
        bibExpoLoadedOnce = true;
        updateBibExpoKPIs();
        renderBibExpoList();
        subscribeBibExpoRealtime();
    } catch (err) {
        console.error('Error loading bib_expo_runners:', err);
        if (listEl) {
            listEl.innerHTML = `<div class="bg-red-50 border border-red-200 rounded-2xl p-6 text-center text-red-700 text-sm font-semibold">Error loading BIB Expo roster: ${escapeBibHtml(err.message || String(err))}</div>`;
        }
    }
}

function subscribeBibExpoRealtime() {
    if (bibExpoRealtimeChannel) return;
    const badge = document.getElementById('expo-realtime-badge');

    bibExpoRealtimeChannel = supabaseClient
        .channel('bib-expo-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bib_expo_runners' }, (payload) => {
            const eventType = payload.eventType;
            if (eventType === 'INSERT' && payload.new) {
                const idx = bibExpoRunners.findIndex(r => r.id === payload.new.id || r.bib_number === payload.new.bib_number);
                if (idx >= 0) bibExpoRunners[idx] = payload.new;
                else bibExpoRunners.push(payload.new);
                bibExpoRunners.sort((a, b) => String(a.bib_number || '').localeCompare(String(b.bib_number || ''), undefined, { numeric: true, sensitivity: 'base' }));
            } else if (eventType === 'UPDATE' && payload.new) {
                const idx = bibExpoRunners.findIndex(r => r.id === payload.new.id);
                if (idx >= 0) bibExpoRunners[idx] = payload.new;
                else bibExpoRunners.push(payload.new);
                if (payload.new.bib_collected) {
                    const info = parseBibCollectedBy(payload.new.bib_collected_by);
                    showBibSyncToast(`Live Sync: BIB ${payload.new.bib_number} collected by ${info.collector || 'Self'}${info.desk ? ` (${info.desk})` : ''}`);
                } else {
                    showBibSyncToast(`Live Sync: BIB ${payload.new.bib_number} updated`);
                }
            } else if (eventType === 'DELETE' && payload.old) {
                bibExpoRunners = bibExpoRunners.filter(r => r.id !== payload.old.id);
            }
            updateBibExpoKPIs();
            renderBibExpoList();
        })
        .subscribe((status) => {
            if (!badge) return;
            if (status === 'SUBSCRIBED') {
                badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-200';
                badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> LIVE SYNC ON';
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200';
                badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-500"></span> SYNC RETRYING';
            }
        });
}

function updateBibExpoKPIs() {
    const total = bibExpoRunners.length;
    const collected = bibExpoRunners.filter(r => r.bib_collected).length;
    const pending = total - collected;
    const pct = total > 0 ? Math.round((collected / total) * 100) : 0;

    let count21k = 0;
    let count10k = 0;
    let count5k = 0;
    bibExpoRunners.forEach(r => {
        const race = String(r.race || '').toUpperCase();
        if (race.includes('21.1') || race.includes('21K')) count21k++;
        else if (race.includes('10K')) count10k++;
        else count5k++;
    });

    const kpiTotal = document.getElementById('kpi-total');
    const kpiBreakdown = document.getElementById('kpi-race-breakdown');
    const kpiCollected = document.getElementById('kpi-collected');
    const kpiCollectedPct = document.getElementById('kpi-collected-pct');
    const kpiBar = document.getElementById('kpi-progress-bar');
    const kpiPending = document.getElementById('kpi-pending');

    if (kpiTotal) kpiTotal.textContent = total;
    if (kpiBreakdown) kpiBreakdown.textContent = `21.1K: ${count21k} • 10K: ${count10k} • 5K: ${count5k}`;
    if (kpiCollected) kpiCollected.textContent = collected;
    if (kpiCollectedPct) kpiCollectedPct.textContent = `(${pct}%)`;
    if (kpiBar) kpiBar.style.width = `${pct}%`;
    if (kpiPending) kpiPending.textContent = pending;
}

function onBibSearchChange() {
    const input = document.getElementById('bib-search-input');
    const clearBtn = document.getElementById('bib-search-clear');
    if (clearBtn) {
        clearBtn.classList.toggle('hidden', !(input && input.value.length > 0));
    }
    bibExpoDisplayLimit = 100;
    renderBibExpoList();
}

function clearBibSearch() {
    const input = document.getElementById('bib-search-input');
    if (input) {
        input.value = '';
        input.focus();
    }
    onBibSearchChange();
}

function setBibStatusFilter(status) {
    bibExpoStatusFilter = status;
    bibExpoDisplayLimit = 100;

    const allBtn = document.getElementById('pill-status-all');
    const pendBtn = document.getElementById('pill-status-pending');
    const collBtn = document.getElementById('pill-status-collected');

    const inactive = 'px-3.5 py-1.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer transition-colors';
    if (allBtn) allBtn.className = status === 'all' ? 'px-3.5 py-1.5 rounded-full text-xs font-bold bg-gray-900 text-white cursor-pointer transition-colors' : inactive;
    if (pendBtn) pendBtn.className = status === 'pending' ? 'px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#F97316] text-white cursor-pointer transition-colors' : inactive;
    if (collBtn) collBtn.className = status === 'collected' ? 'px-3.5 py-1.5 rounded-full text-xs font-bold bg-green-600 text-white cursor-pointer transition-colors' : inactive;

    renderBibExpoList();
}

function showMoreBibRunners() {
    bibExpoDisplayLimit += 100;
    renderBibExpoList();
}

function formatCollectedTime(iso) {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
        return iso;
    }
}

function parseBibCollectedBy(rawVal) {
    const val = String(rawVal || '').trim();
    if (!val) return { collector: '', desk: '' };
    const sep = ' | Desk: ';
    const idx = val.indexOf(sep);
    if (idx !== -1) {
        return {
            collector: val.slice(0, idx).trim(),
            desk: val.slice(idx + sep.length).trim()
        };
    }
    return { collector: val, desk: '' };
}

function formatBibCollectedByValue(collectorName, deskName) {
    const c = String(collectorName || '').trim() || 'Self';
    const d = String(deskName || '').trim();
    return d ? `${c} | Desk: ${d}` : c;
}

function renderBibExpoList() {
    const listEl = document.getElementById('bib-expo-list');
    if (!listEl) return;

    const searchRaw = (document.getElementById('bib-search-input')?.value || '').trim().toLowerCase();
    const raceFilter = document.getElementById('bib-filter-race')?.value || 'all';
    const sizeFilter = document.getElementById('bib-filter-size')?.value || 'all';
    const digitsOnlySearch = searchRaw.replace(/\D/g, '');

    const filtered = bibExpoRunners.filter(r => {
        if (bibExpoStatusFilter === 'pending' && r.bib_collected) return false;
        if (bibExpoStatusFilter === 'collected' && !r.bib_collected) return false;

        if (raceFilter !== 'all') {
            const raceStr = String(r.race || '').toUpperCase();
            if (!raceStr.includes(raceFilter)) return false;
        }

        if (sizeFilter !== 'all') {
            const sz = String(r.tshirt_size || '').trim().toUpperCase();
            if (sizeFilter === 'NA') {
                if (sz && sz !== 'NA' && sz !== 'N/A' && sz !== 'NO SHIRT' && sz !== '-') return false;
            } else if (sz !== sizeFilter) {
                return false;
            }
        }

        if (searchRaw) {
            const bibMatch = String(r.bib_number || '').toLowerCase().includes(searchRaw);
            const nameMatch = String(r.full_name || '').toLowerCase().includes(searchRaw);
            const bibNameMatch = String(r.bib_name || '').toLowerCase().includes(searchRaw);
            const phoneStr = String(r.phone || '').toLowerCase();
            const ePhoneStr = String(r.emergency_phone || '').toLowerCase();
            const phoneMatch = phoneStr.includes(searchRaw) || ePhoneStr.includes(searchRaw) ||
                (digitsOnlySearch.length >= 3 && (phoneStr.replace(/\D/g, '').includes(digitsOnlySearch) || ePhoneStr.replace(/\D/g, '').includes(digitsOnlySearch)));
            const regnMatch = String(r.regn_ref || '').toLowerCase().includes(searchRaw);
            const groupMatch = String(r.running_group || '').toLowerCase().includes(searchRaw);

            if (!bibMatch && !nameMatch && !bibNameMatch && !phoneMatch && !regnMatch && !groupMatch) {
                return false;
            }
        }
        return true;
    });

    const kpiShowing = document.getElementById('kpi-showing');
    if (kpiShowing) kpiShowing.textContent = filtered.length;

    if (bibExpoRunners.length === 0) {
        listEl.innerHTML = `
            <div class="bg-white rounded-2xl border border-dashed border-gray-300 p-10 text-center space-y-3">
                <i class="fas fa-file-upload text-4xl text-orange-400"></i>
                <h3 class="text-lg font-bold text-gray-900">No Runners in BIB Expo Desk Yet</h3>
                <p class="text-sm text-gray-500 max-w-md mx-auto">Click <strong>Upload IQ301 CSV / Excel</strong> above to load the runner sheet in seconds.</p>
                <button onclick="openBibUploadModal()" class="mt-2 bg-[#F97316] hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer">
                    <i class="fas fa-file-upload mr-1.5"></i> Upload Runner Sheet
                </button>
            </div>
        `;
        return;
    }

    if (filtered.length === 0) {
        listEl.innerHTML = `
            <div class="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-2">
                <i class="fas fa-search text-3xl text-gray-300"></i>
                <p class="text-base font-bold text-gray-700">No matching runners found</p>
                <p class="text-xs text-gray-500">Try searching by partial phone number, BIB number, or clearing active filters.</p>
            </div>
        `;
        return;
    }

    const visible = filtered.slice(0, bibExpoDisplayLimit);
    const cardsHtml = visible.map(r => {
        const isCollected = !!r.bib_collected;
        const raceUpper = String(r.race || '').toUpperCase();
        const raceBadgeCls = raceUpper.includes('21.1')
            ? 'bg-purple-100 text-purple-800 border-purple-200'
            : raceUpper.includes('10K')
                ? 'bg-blue-100 text-blue-800 border-blue-200'
                : 'bg-teal-100 text-teal-800 border-teal-200';
        const tshirt = r.tshirt_size && r.tshirt_size !== '-' ? r.tshirt_size : 'N/A';
        const phoneDisplay = r.phone || (r.emergency_phone ? `${r.emergency_phone} (Emerg)` : 'No Phone');
        const collectedInfo = parseBibCollectedBy(r.bib_collected_by);

        return `
            <div class="bg-white rounded-2xl border ${isCollected ? 'border-green-300 bg-green-50/30' : 'border-gray-200 hover:border-orange-300'} p-4 shadow-sm transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div class="flex items-start gap-3.5 min-w-0 flex-1">
                    <div class="shrink-0 w-20 sm:w-24 py-2.5 px-2 rounded-xl text-center border ${isCollected ? 'bg-green-600 text-white border-green-700' : 'bg-gray-900 text-white border-gray-800'}">
                        <div class="text-[10px] uppercase tracking-wider opacity-75 font-bold">BIB</div>
                        <div class="text-lg sm:text-xl font-black font-mono leading-tight">${escapeBibHtml(r.bib_number)}</div>
                    </div>

                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex flex-wrap items-center gap-2">
                            <h3 class="text-base sm:text-lg font-extrabold text-gray-900 truncate">${escapeBibHtml(r.full_name)}</h3>
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${raceBadgeCls}">${escapeBibHtml(r.race)}</span>
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-orange-100 text-orange-800 border border-orange-200">
                                <i class="fas fa-tshirt mr-1"></i>${escapeBibHtml(tshirt)}
                            </span>
                            ${r.gender ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600">${escapeBibHtml(r.gender)}</span>` : ''}
                        </div>

                        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
                            <span class="font-semibold text-gray-800"><i class="fas fa-phone-alt text-gray-400 mr-1"></i>${escapeBibHtml(phoneDisplay)}</span>
                            ${r.bib_name ? `<span><i class="fas fa-id-badge text-gray-400 mr-1"></i>Bib Name: <strong>${escapeBibHtml(r.bib_name)}</strong></span>` : ''}
                            ${r.running_group ? `<span><i class="fas fa-users text-gray-400 mr-1"></i>${escapeBibHtml(r.running_group)}</span>` : ''}
                            ${r.blood_group ? `<span class="text-red-700 font-semibold"><i class="fas fa-tint mr-1"></i>${escapeBibHtml(r.blood_group)}</span>` : ''}
                            ${r.regn_ref ? `<span class="text-gray-400 font-mono">Ref: ${escapeBibHtml(r.regn_ref)}</span>` : ''}
                        </div>

                        ${isCollected ? `
                            <div class="inline-flex flex-wrap items-center gap-2 text-xs font-bold text-green-700 bg-green-100 px-3 py-1 rounded-lg mt-1">
                                <i class="fas fa-check-circle"></i>
                                <span>Collected by <strong>${escapeBibHtml(collectedInfo.collector || 'Self')}</strong>${collectedInfo.desk ? ` <span class="font-normal text-green-700/80">(Desk: ${escapeBibHtml(collectedInfo.desk)})</span>` : ''} • ${escapeBibHtml(formatCollectedTime(r.bib_collected_at))}</span>
                            </div>
                        ` : ''}
                        ${r.notes ? `<div class="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg inline-block mt-1"><i class="fas fa-sticky-note mr-1"></i>${escapeBibHtml(r.notes)}</div>` : ''}
                    </div>
                </div>

                <div class="flex items-center gap-2 shrink-0 justify-end border-t md:border-t-0 pt-3 md:pt-0">
                    <button onclick="openEditBibRunnerModal('${r.id}')" class="px-3 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer" title="Edit Details / Notes">
                        <i class="fas fa-edit"></i>
                    </button>
                    ${isCollected ? `
                        <button onclick="unmarkBibCollected('${r.id}')" class="px-4 py-2.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition-colors cursor-pointer">
                            <i class="fas fa-undo mr-1"></i> Undo
                        </button>
                    ` : `
                        <button onclick="openCollectBibModal('${r.id}')" class="flex-1 md:flex-none px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 active:scale-[0.98] text-white text-sm font-extrabold shadow-sm transition-all cursor-pointer">
                            <i class="fas fa-check mr-1.5"></i> Mark Collected
                        </button>
                    `}
                </div>
            </div>
        `;
    }).join('');

    const showMoreHtml = filtered.length > bibExpoDisplayLimit
        ? `<div class="text-center pt-2">
                <button onclick="showMoreBibRunners()" class="px-6 py-2.5 rounded-xl bg-white border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm cursor-pointer">
                    Show Next 100 Runners (${visible.length} of ${filtered.length} shown)
                </button>
           </div>`
        : '';

    listEl.innerHTML = cardsHtml + showMoreHtml;
}

function openCollectBibModal(id) {
    const runner = bibExpoRunners.find(r => r.id === id);
    if (!runner) return;

    const tshirt = runner.tshirt_size && runner.tshirt_size !== '-' ? runner.tshirt_size : 'N/A';
    const defaultDesk = getExpoCounterName();

    document.getElementById('edit-modal-title').textContent = `Collect BIB — ${runner.bib_number}`;
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-collect-bib" class="space-y-5">
            <div class="bg-orange-50/70 border border-orange-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <div class="text-base font-extrabold text-gray-900">${escapeBibHtml(runner.full_name)}</div>
                    <div class="text-xs text-gray-600 mt-0.5">
                        ${escapeBibHtml(runner.race)} • T-Shirt: <strong>${escapeBibHtml(tshirt)}</strong> • Phone: <strong>${escapeBibHtml(runner.phone || runner.emergency_phone || 'N/A')}</strong>
                    </div>
                </div>
                <span class="px-3 py-1 rounded-lg bg-gray-900 text-white font-mono font-black text-sm">BIB ${escapeBibHtml(runner.bib_number)}</span>
            </div>

            <div>
                <label class="block text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">Who is collecting the BIB?</label>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label id="lbl-collect-self" class="flex items-start gap-3 p-3.5 rounded-xl border-2 border-[#F97316] bg-orange-50/50 cursor-pointer transition-all">
                        <input type="radio" name="cb-collector-type" value="self" checked class="mt-0.5 w-4 h-4 accent-[#F97316]">
                        <div>
                            <div class="text-sm font-extrabold text-gray-900">Self (${escapeBibHtml(runner.full_name)})</div>
                            <div class="text-xs text-gray-500">Runner collecting in person</div>
                        </div>
                    </label>
                    <label id="lbl-collect-other" class="flex items-start gap-3 p-3.5 rounded-xl border-2 border-gray-200 bg-white hover:border-gray-300 cursor-pointer transition-all">
                        <input type="radio" name="cb-collector-type" value="other" class="mt-0.5 w-4 h-4 accent-[#F97316]">
                        <div>
                            <div class="text-sm font-extrabold text-gray-900">Someone Else</div>
                            <div class="text-xs text-gray-500">Friend, family, or representative</div>
                        </div>
                    </label>
                </div>
            </div>

            <div id="cb-other-details" class="hidden bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-3">
                <div>
                    <label class="block text-xs font-bold text-gray-700 mb-1">Collector Full Name *</label>
                    <input type="text" id="cb-other-name" placeholder="Enter name of person collecting the BIB" class="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-sm font-semibold focus:ring-2 focus:ring-[#F97316] focus:border-[#F97316] outline-none">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-700 mb-1">Collector Phone / Relation (Optional)</label>
                    <input type="text" id="cb-other-note" placeholder="e.g. 9876543210 • Friend" class="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#F97316] focus:border-[#F97316] outline-none">
                </div>
            </div>

            <div class="flex items-center justify-between gap-3 bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs">
                <span class="font-bold text-gray-600"><i class="fas fa-desktop mr-1.5 text-gray-400"></i>Issuing Counter / Admin:</span>
                <input type="text" id="cb-desk-name" value="${escapeBibHtml(defaultDesk)}" class="bg-white border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-gray-800 w-44 text-right">
            </div>

            <div class="flex justify-end gap-3 pt-2 border-t">
                <button type="button" onclick="closeEditModal()" class="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-50 cursor-pointer">Cancel</button>
                <button type="submit" id="cb-submit-btn" class="px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer">
                    <i class="fas fa-check mr-1.5"></i> Confirm &amp; Mark Collected
                </button>
            </div>
        </form>
    `;
    document.getElementById('edit-modal').classList.remove('hidden');

    const radios = document.querySelectorAll('input[name="cb-collector-type"]');
    const otherWrap = document.getElementById('cb-other-details');
    const otherNameInput = document.getElementById('cb-other-name');
    const lblSelf = document.getElementById('lbl-collect-self');
    const lblOther = document.getElementById('lbl-collect-other');

    radios.forEach(radio => {
        radio.addEventListener('change', () => {
            const isOther = radio.value === 'other' && radio.checked;
            if (otherWrap) otherWrap.classList.toggle('hidden', !isOther);
            if (otherNameInput) {
                otherNameInput.required = isOther;
                if (isOther) setTimeout(() => otherNameInput.focus(), 50);
            }
            if (lblSelf) {
                lblSelf.className = isOther
                    ? 'flex items-start gap-3 p-3.5 rounded-xl border-2 border-gray-200 bg-white hover:border-gray-300 cursor-pointer transition-all'
                    : 'flex items-start gap-3 p-3.5 rounded-xl border-2 border-[#F97316] bg-orange-50/50 cursor-pointer transition-all';
            }
            if (lblOther) {
                lblOther.className = isOther
                    ? 'flex items-start gap-3 p-3.5 rounded-xl border-2 border-[#F97316] bg-orange-50/50 cursor-pointer transition-all'
                    : 'flex items-start gap-3 p-3.5 rounded-xl border-2 border-gray-200 bg-white hover:border-gray-300 cursor-pointer transition-all';
            }
        });
    });

    document.getElementById('form-collect-bib').onsubmit = async (e) => {
        e.preventDefault();
        const selectedType = document.querySelector('input[name="cb-collector-type"]:checked')?.value || 'self';
        const otherName = (document.getElementById('cb-other-name')?.value || '').trim();
        const otherNote = (document.getElementById('cb-other-note')?.value || '').trim();
        const deskName = (document.getElementById('cb-desk-name')?.value || '').trim() || defaultDesk;

        if (selectedType === 'other' && !otherName) {
            alert('Please enter the name of the person collecting the BIB.');
            otherNameInput?.focus();
            return;
        }

        const collectorDisplay = selectedType === 'self' ? `Self (${runner.full_name})` : otherName;
        const extraNote = selectedType === 'other' && otherNote
            ? `Collected by ${otherName} (${otherNote})`
            : '';

        const submitBtn = document.getElementById('cb-submit-btn');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1.5"></i> Saving...';
        }

        await markBibCollected(id, collectorDisplay, deskName, extraNote);
        closeEditModal();
    };
}

async function markBibCollected(id, collectorDisplay = null, deskName = null, extraNote = '') {
    const runner = bibExpoRunners.find(r => r.id === id);
    if (!runner) return;

    const finalDesk = (deskName || getExpoCounterName() || '').trim();
    const finalCollector = (collectorDisplay || `Self (${runner.full_name})`).trim();
    const collectedByStored = formatBibCollectedByValue(finalCollector, finalDesk);
    const nowIso = new Date().toISOString();

    const updateFields = {
        bib_collected: true,
        bib_collected_at: nowIso,
        bib_collected_by: collectedByStored,
        updated_at: nowIso
    };

    if (extraNote) {
        const existingNotes = (runner.notes || '').trim();
        updateFields.notes = existingNotes ? `${existingNotes} | ${extraNote}` : extraNote;
    }

    const { data, error } = await supabaseClient
        .from('bib_expo_runners')
        .update(updateFields)
        .eq('id', id)
        .eq('bib_collected', false)
        .select();

    if (error) {
        alert('Error marking BIB collected: ' + error.message);
        return;
    }

    if (!data || data.length === 0) {
        const { data: latest } = await supabaseClient
            .from('bib_expo_runners')
            .select('*')
            .eq('id', id)
            .single();

        if (latest) {
            const idx = bibExpoRunners.findIndex(r => r.id === id);
            if (idx >= 0) bibExpoRunners[idx] = latest;
            updateBibExpoKPIs();
            renderBibExpoList();
            const info = parseBibCollectedBy(latest.bib_collected_by);
            alert(`Already collected!\n\nBIB ${latest.bib_number} (${latest.full_name}) was just marked collected by "${info.collector || 'another person'}"${info.desk ? ` at ${info.desk}` : ''} (${formatCollectedTime(latest.bib_collected_at)}).`);
        }
        return;
    }

    const updated = data[0];
    const idx = bibExpoRunners.findIndex(r => r.id === id);
    if (idx >= 0) bibExpoRunners[idx] = updated;
    updateBibExpoKPIs();
    renderBibExpoList();
    showBibSyncToast(`BIB ${updated.bib_number} collected by ${finalCollector}`);
}

async function unmarkBibCollected(id) {
    const runner = bibExpoRunners.find(r => r.id === id);
    if (!runner) return;
    if (!confirm(`Revert collection status for BIB ${runner.bib_number} (${runner.full_name}) back to Pending Pickup?`)) return;

    const nowIso = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('bib_expo_runners')
        .update({
            bib_collected: false,
            bib_collected_at: null,
            bib_collected_by: null,
            updated_at: nowIso
        })
        .eq('id', id)
        .select();

    if (error) {
        alert('Error reverting BIB status: ' + error.message);
        return;
    }
    if (data && data[0]) {
        const idx = bibExpoRunners.findIndex(r => r.id === id);
        if (idx >= 0) bibExpoRunners[idx] = data[0];
    }
    updateBibExpoKPIs();
    renderBibExpoList();
    showBibSyncToast(`BIB ${runner.bib_number} reverted to Pending`);
}

function openEditBibRunnerModal(id) {
    const runner = bibExpoRunners.find(r => r.id === id);
    if (!runner) return;

    const collectedInfo = parseBibCollectedBy(runner.bib_collected_by);

    document.getElementById('edit-modal-title').textContent = `Runner Details — BIB ${runner.bib_number}`;
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-edit-bib-runner" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">BIB Number</label>
                    <input type="text" value="${escapeBibHtml(runner.bib_number)}" disabled class="w-full border rounded-lg p-2.5 bg-gray-100 font-mono font-bold text-gray-700">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Category</label>
                    <select id="eb-race" class="w-full border rounded-lg p-2.5 text-sm font-semibold">
                        <option value="21.1K TIMED RUN" ${String(runner.race).includes('21.1') ? 'selected' : ''}>21.1K TIMED RUN</option>
                        <option value="10K TIMED RUN" ${String(runner.race).includes('10K') ? 'selected' : ''}>10K TIMED RUN</option>
                        <option value="5K FUN RUN" ${String(runner.race).includes('5K') ? 'selected' : ''}>5K FUN RUN</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Full Name *</label>
                    <input type="text" id="eb-full-name" required value="${escapeBibHtml(runner.full_name)}" class="w-full border rounded-lg p-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Name Printed on BIB</label>
                    <input type="text" id="eb-bib-name" value="${escapeBibHtml(runner.bib_name || '')}" class="w-full border rounded-lg p-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Phone Number</label>
                    <input type="text" id="eb-phone" value="${escapeBibHtml(runner.phone || '')}" class="w-full border rounded-lg p-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">T-Shirt Size</label>
                    <input type="text" id="eb-size" value="${escapeBibHtml(runner.tshirt_size || '')}" class="w-full border rounded-lg p-2.5 text-sm uppercase">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Running Group / Club</label>
                    <input type="text" id="eb-group" value="${escapeBibHtml(runner.running_group || '')}" class="w-full border rounded-lg p-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Emergency Phone</label>
                    <input type="text" id="eb-eph" value="${escapeBibHtml(runner.emergency_phone || '')}" class="w-full border rounded-lg p-2.5 text-sm">
                </div>
            </div>
            ${runner.bib_collected ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-green-50 border border-green-200 rounded-xl p-3.5">
                    <div>
                        <label class="block text-xs font-bold text-green-800 mb-1">Collected By (Runner / Representative)</label>
                        <input type="text" id="eb-collected-by" value="${escapeBibHtml(collectedInfo.collector)}" placeholder="e.g. Self or Friend Name" class="w-full bg-white border border-green-300 rounded-lg p-2 text-sm font-semibold">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-green-800 mb-1">Issued Counter / Admin</label>
                        <input type="text" id="eb-collected-desk" value="${escapeBibHtml(collectedInfo.desk || getExpoCounterName())}" class="w-full bg-white border border-green-300 rounded-lg p-2 text-sm">
                    </div>
                </div>
            ` : ''}
            <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Desk Notes (e.g. "Collected by friend Arjun", "Size swapped XL->L")</label>
                <textarea id="eb-notes" rows="2" class="w-full border rounded-lg p-2.5 text-sm" placeholder="Optional handover note...">${escapeBibHtml(runner.notes || '')}</textarea>
            </div>
            <div class="flex justify-end gap-3 pt-2 border-t">
                <button type="button" onclick="closeEditModal()" class="px-4 py-2 rounded-lg border text-sm font-bold text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit" class="px-5 py-2 rounded-lg bg-[#F97316] text-white text-sm font-bold hover:bg-orange-600">Save Changes</button>
            </div>
        </form>
    `;
    document.getElementById('edit-modal').classList.remove('hidden');

    document.getElementById('form-edit-bib-runner').onsubmit = async (e) => {
        e.preventDefault();
        const updates = {
            race: document.getElementById('eb-race').value,
            full_name: document.getElementById('eb-full-name').value.trim(),
            bib_name: document.getElementById('eb-bib-name').value.trim(),
            phone: document.getElementById('eb-phone').value.trim(),
            tshirt_size: document.getElementById('eb-size').value.trim().toUpperCase(),
            running_group: document.getElementById('eb-group').value.trim(),
            emergency_phone: document.getElementById('eb-eph').value.trim(),
            notes: document.getElementById('eb-notes').value.trim(),
            updated_at: new Date().toISOString()
        };
        if (runner.bib_collected) {
            const cName = (document.getElementById('eb-collected-by')?.value || '').trim() || `Self (${updates.full_name})`;
            const dName = (document.getElementById('eb-collected-desk')?.value || '').trim();
            updates.bib_collected_by = formatBibCollectedByValue(cName, dName);
        }
        const { data, error } = await supabaseClient.from('bib_expo_runners').update(updates).eq('id', id).select();
        if (error) {
            alert('Failed to update runner: ' + error.message);
            return;
        }
        if (data && data[0]) {
            const idx = bibExpoRunners.findIndex(r => r.id === id);
            if (idx >= 0) bibExpoRunners[idx] = data[0];
        }
        closeEditModal();
        updateBibExpoKPIs();
        renderBibExpoList();
        showBibSyncToast(`Updated BIB ${runner.bib_number}`);
    };
}

function openAddSpotRunnerModal() {
    document.getElementById('edit-modal-title').textContent = 'Add Spot Registration Runner';
    document.getElementById('edit-modal-content').innerHTML = `
        <form id="form-spot-runner" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">BIB Number *</label>
                    <input type="text" id="sr-bib" required placeholder="e.g. T241 or S001" class="w-full border rounded-lg p-2.5 text-sm font-mono uppercase">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Category *</label>
                    <select id="sr-race" class="w-full border rounded-lg p-2.5 text-sm font-semibold">
                        <option value="5K FUN RUN">5K FUN RUN</option>
                        <option value="10K TIMED RUN">10K TIMED RUN</option>
                        <option value="21.1K TIMED RUN">21.1K TIMED RUN</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Full Name *</label>
                    <input type="text" id="sr-name" required class="w-full border rounded-lg p-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Phone Number *</label>
                    <input type="text" id="sr-phone" required class="w-full border rounded-lg p-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Gender</label>
                    <select id="sr-gender" class="w-full border rounded-lg p-2.5 text-sm">
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">T-Shirt Size</label>
                    <select id="sr-size" class="w-full border rounded-lg p-2.5 text-sm">
                        <option value="M">M</option>
                        <option value="L">L</option>
                        <option value="S">S</option>
                        <option value="XL">XL</option>
                        <option value="XXL">XXL</option>
                        <option value="XS">XS</option>
                        <option value="3XL">3XL</option>
                        <option value="NA">NA</option>
                    </select>
                </div>
            </div>
            <div class="space-y-2.5 bg-green-50/70 border border-green-200 rounded-xl p-3">
                <label class="flex items-center gap-2 text-sm font-bold text-green-700 cursor-pointer">
                    <input type="checkbox" id="sr-collected" checked class="w-4 h-4 accent-green-600">
                    Mark BIB as Collected right now (${escapeBibHtml(getExpoCounterName())})
                </label>
                <div id="sr-collector-wrap" class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <select id="sr-collect-type" class="bg-white border border-green-300 rounded-lg p-2 text-xs font-bold text-gray-800">
                        <option value="self">Collected by: Self (Runner)</option>
                        <option value="other">Collected by: Someone Else</option>
                    </select>
                    <input type="text" id="sr-collector-name" placeholder="Enter collector name..." class="hidden bg-white border border-green-300 rounded-lg p-2 text-xs font-semibold">
                </div>
            </div>
            <div class="flex justify-end gap-3 pt-2 border-t">
                <button type="button" onclick="closeEditModal()" class="px-4 py-2 rounded-lg border text-sm font-bold text-gray-600">Cancel</button>
                <button type="submit" class="px-5 py-2 rounded-lg bg-[#F97316] text-white text-sm font-bold hover:bg-orange-600">Add Runner</button>
            </div>
        </form>
    `;
    document.getElementById('edit-modal').classList.remove('hidden');

    const srCollectedChk = document.getElementById('sr-collected');
    const srWrap = document.getElementById('sr-collector-wrap');
    const srType = document.getElementById('sr-collect-type');
    const srCName = document.getElementById('sr-collector-name');
    if (srCollectedChk && srWrap) {
        srCollectedChk.addEventListener('change', () => {
            srWrap.classList.toggle('hidden', !srCollectedChk.checked);
        });
    }
    if (srType && srCName) {
        srType.addEventListener('change', () => {
            const isOther = srType.value === 'other';
            srCName.classList.toggle('hidden', !isOther);
            srCName.required = isOther && !!srCollectedChk?.checked;
            if (isOther) srCName.focus();
        });
    }

    document.getElementById('form-spot-runner').onsubmit = async (e) => {
        e.preventDefault();
        const collectedNow = document.getElementById('sr-collected').checked;
        const runnerName = document.getElementById('sr-name').value.trim();
        const cType = document.getElementById('sr-collect-type')?.value || 'self';
        const cOther = (document.getElementById('sr-collector-name')?.value || '').trim();
        if (collectedNow && cType === 'other' && !cOther) {
            alert('Please enter the collector name.');
            return;
        }
        const collectorVal = collectedNow
            ? formatBibCollectedByValue(cType === 'self' ? `Self (${runnerName})` : cOther, getExpoCounterName())
            : null;
        const nowIso = new Date().toISOString();
        const row = {
            bib_number: document.getElementById('sr-bib').value.trim().toUpperCase(),
            regn_ref: 'SPOT',
            full_name: runnerName,
            bib_name: runnerName,
            phone: document.getElementById('sr-phone').value.trim(),
            gender: document.getElementById('sr-gender').value,
            race: document.getElementById('sr-race').value,
            tshirt_size: document.getElementById('sr-size').value,
            bib_collected: collectedNow,
            bib_collected_at: collectedNow ? nowIso : null,
            bib_collected_by: collectorVal,
            updated_at: nowIso
        };

        const { data, error } = await supabaseClient.from('bib_expo_runners').insert([row]).select();
        if (error) {
            alert('Error adding spot runner: ' + error.message);
            return;
        }
        if (data && data[0]) {
            bibExpoRunners.push(data[0]);
            bibExpoRunners.sort((a, b) => String(a.bib_number || '').localeCompare(String(b.bib_number || ''), undefined, { numeric: true, sensitivity: 'base' }));
        }
        closeEditModal();
        updateBibExpoKPIs();
        renderBibExpoList();
        showBibSyncToast(`Spot runner ${row.bib_number} added`);
    };
}

function openBibUploadModal() {
    parsedBibImportRows = [];
    const modal = document.getElementById('bib-upload-modal');
    const fileInput = document.getElementById('bib-upload-file');
    const previewEl = document.getElementById('bib-upload-preview');
    const progressEl = document.getElementById('bib-upload-progress');
    const startBtn = document.getElementById('btn-start-bib-import');

    if (fileInput) {
        fileInput.value = '';
        fileInput.onchange = handleBibFileSelected;
    }
    if (previewEl) {
        previewEl.classList.add('hidden');
        previewEl.innerHTML = '';
    }
    if (progressEl) progressEl.classList.add('hidden');
    if (startBtn) startBtn.disabled = true;
    if (modal) modal.classList.remove('hidden');
}

function closeBibUploadModal() {
    const modal = document.getElementById('bib-upload-modal');
    if (modal) modal.classList.add('hidden');
}

function normalizeBibGender(val) {
    const g = String(val || '').trim().toUpperCase();
    if (g === 'M' || g === 'MALE') return 'Male';
    if (g === 'F' || g === 'FEMALE') return 'Female';
    return String(val || '').trim();
}

function formatBibExcelDate(val, includeTime = false) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number' || /^\d+(\.\d+)?$/.test(String(val).trim())) {
        const num = Number(val);
        if (num > 1000 && num < 80000 && typeof XLSX !== 'undefined' && XLSX.SSF && XLSX.SSF.parse_date_code) {
            const d = XLSX.SSF.parse_date_code(num);
            if (d && d.y && d.m && d.d) {
                const dd = String(d.d).padStart(2, '0');
                const mm = String(d.m).padStart(2, '0');
                const yyyy = String(d.y);
                if (includeTime && (d.H || d.M)) {
                    const hh = String(d.H || 0).padStart(2, '0');
                    const mi = String(d.M || 0).padStart(2, '0');
                    return `${dd}-${mm}-${yyyy} ${hh}:${mi}`;
                }
                return `${dd}-${mm}-${yyyy}`;
            }
        }
    }
    return String(val).trim() || null;
}

function cleanBibPhone(val) {
    if (!val) return '';
    return String(val).trim().replace(/\.0$/, '');
}

function parseIQ301RowsMatrix(matrix) {
    let headerIdx = -1;
    let colMap = {};

    for (let i = 0; i < Math.min(matrix.length, 40); i++) {
        const row = matrix[i];
        if (!Array.isArray(row)) continue;
        const normalized = row.map(c => String(c || '').trim().toLowerCase());
        const bibCol = normalized.findIndex(c => c === 'bib number' || c === 'bib_number' || c === 'bib no' || c === 'bib');
        const nameCol = normalized.findIndex(c => c === 'full name' || c === 'full_name' || c === 'name');
        if (bibCol !== -1 && nameCol !== -1) {
            headerIdx = i;
            normalized.forEach((h, idx) => {
                if (h && colMap[h] === undefined) colMap[h] = idx;
            });
            break;
        }
    }

    if (headerIdx === -1) {
        throw new Error('Could not find "BIB Number" and "Full Name" header columns in this file.');
    }

    const getVal = (row, ...aliases) => {
        for (const a of aliases) {
            const idx = colMap[a];
            if (idx !== undefined && row[idx] !== undefined && row[idx] !== null) {
                const s = String(row[idx]).trim();
                if (s !== '') return s;
            }
        }
        return '';
    };

    const getRaw = (row, ...aliases) => {
        for (const a of aliases) {
            const idx = colMap[a];
            if (idx !== undefined && row[idx] !== undefined && row[idx] !== null && String(row[idx]).trim() !== '') {
                return row[idx];
            }
        }
        return '';
    };

    const byBib = new Map();
    let skippedUnbibbed = 0;
    let missingPhoneCount = 0;

    for (let i = headerIdx + 1; i < matrix.length; i++) {
        const row = matrix[i];
        if (!Array.isArray(row) || row.every(c => String(c || '').trim() === '')) continue;

        const bibRaw = getVal(row, 'bib number', 'bib_number', 'bib no', 'bib').toUpperCase();
        const fullName = getVal(row, 'full name', 'full_name', 'name');
        if (!bibRaw || !fullName || /^\d{6,}$/.test(bibRaw) || fullName.includes('@')) {
            if (fullName || bibRaw || getVal(row, 'regn ref', 'regn_ref')) skippedUnbibbed++;
            continue;
        }

        const regnRef = getVal(row, 'regn ref', 'regn_ref');
        let runningGroup = getVal(row, 'running group', 'running_group');
        if (!runningGroup) {
            if (regnRef.toLowerCase() === 'army') runningGroup = 'Army (Secunderabad)';
            else if (regnRef.toLowerCase() === 'vuya') runningGroup = 'Vuya';
        }

        let bloodGroup = getVal(row, 'blood group', 'blood_group');
        let totalPaid = getVal(row, 'total paid', 'total_paid');
        if (totalPaid && !/^\d+(\.\d+)?$/.test(totalPaid)) {
            if (!bloodGroup && totalPaid !== '-') {
                bloodGroup = totalPaid;
            }
            totalPaid = '';
        }

        const phone = cleanBibPhone(getVal(row, 'phone number', 'phone', 'mobile'));
        const emergencyPhone = cleanBibPhone(getVal(row, 'e phone', 'emergency_phone', 'emergency phone'));
        if (!phone && !emergencyPhone) missingPhoneCount++;

        const firstName = getVal(row, 'first name', 'first_name');
        const lastName = getVal(row, 'last name', 'last_name');
        const raceRaw = getVal(row, 'race', 'category') || '5K FUN RUN';

        // Omit bib_collected fields so existing handover progress is preserved on upsert
        byBib.set(bibRaw, {
            bib_number: bibRaw,
            regn_ref: regnRef || null,
            registration_date: formatBibExcelDate(getRaw(row, 'regn date', 'registration date', 'registration_date'), true),
            first_name: firstName || null,
            last_name: lastName || null,
            full_name: fullName,
            email: getVal(row, 'email', 'e-mail id', 'email id') || null,
            phone: phone || null,
            gender: normalizeBibGender(getVal(row, 'gender')) || null,
            dob: formatBibExcelDate(getRaw(row, 'dob'), false),
            race: raceRaw.toUpperCase(),
            bib_name: getVal(row, 'bib name', 'bib_name') || fullName,
            tshirt_size: getVal(row, 'tshirt size', 'tshirt_size', 't-shirt size', 't size', 'size').toUpperCase() || null,
            blood_group: bloodGroup || null,
            emergency_contact_name: getVal(row, 'e name', 'emergency_contact_name', 'emergency contact name', 'emergency contact', 'emergency contact no') || null,
            emergency_phone: emergencyPhone || null,
            running_group: runningGroup || null,
            total_paid: totalPaid || null,
            discount_amount: getVal(row, 'disc', 'discount amount', 'discount_amount') || null,
            coupon_code: getVal(row, 'coupon code', 'coupon_code') || null,
            updated_at: new Date().toISOString()
        });
    }

    return {
        rows: Array.from(byBib.values()),
        skippedUnbibbed,
        missingPhoneCount
    };
}

async function handleBibFileSelected(e) {
    const file = e.target.files?.[0];
    const previewEl = document.getElementById('bib-upload-preview');
    const startBtn = document.getElementById('btn-start-bib-import');
    parsedBibImportRows = [];
    if (startBtn) startBtn.disabled = true;
    if (!file) return;

    if (typeof XLSX === 'undefined') {
        alert('SheetJS parser library failed to load. Please refresh the page and check your internet connection.');
        return;
    }

    try {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });

        let parsedResult = null;
        let matchedSheetName = workbook.SheetNames[0];
        let lastErr = null;

        for (const sheetName of workbook.SheetNames) {
            const sheet = workbook.Sheets[sheetName];
            const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            try {
                parsedResult = parseIQ301RowsMatrix(matrix);
                matchedSheetName = sheetName;
                break;
            } catch (sheetErr) {
                lastErr = sheetErr;
            }
        }

        if (!parsedResult) {
            throw lastErr || new Error('Could not find "BIB Number" and "Full Name" header columns in any sheet.');
        }

        const { rows, skippedUnbibbed, missingPhoneCount } = parsedResult;
        parsedBibImportRows = rows;

        const r21 = rows.filter(r => r.race.includes('21.1')).length;
        const r10 = rows.filter(r => r.race.includes('10K')).length;
        const r5 = rows.length - r21 - r10;

        if (previewEl) {
            previewEl.classList.remove('hidden');
            previewEl.innerHTML = `
                <div class="font-bold text-gray-900 flex flex-wrap items-center gap-2">
                    <i class="fas fa-check-circle text-green-600"></i>
                    Parsed <strong>${rows.length}</strong> unique BIB records from <code>${escapeBibHtml(file.name)}</code>
                    ${workbook.SheetNames.length > 1 ? `<span class="text-xs font-normal text-gray-500">(Sheet: ${escapeBibHtml(matchedSheetName)})</span>` : ''}
                </div>
                <div class="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div class="bg-purple-50 text-purple-800 px-2.5 py-1.5 rounded-lg font-bold">21.1K: ${r21}</div>
                    <div class="bg-blue-50 text-blue-800 px-2.5 py-1.5 rounded-lg font-bold">10K: ${r10}</div>
                    <div class="bg-teal-50 text-teal-800 px-2.5 py-1.5 rounded-lg font-bold">5K: ${r5}</div>
                </div>
                ${skippedUnbibbed > 0 ? `<div class="text-xs text-amber-700"><i class="fas fa-info-circle mr-1"></i>Skipped ${skippedUnbibbed} trailing/un-bibbed row(s) without a valid BIB Number.</div>` : ''}
                ${missingPhoneCount > 0 ? `<div class="text-xs text-gray-500">Note: ${missingPhoneCount} runner(s) have no phone listed and can still be searched by Name or BIB #.</div>` : ''}
            `;
        }
        if (startBtn && rows.length > 0) startBtn.disabled = false;
    } catch (err) {
        console.error('Parse error:', err);
        if (previewEl) {
            previewEl.classList.remove('hidden');
            previewEl.innerHTML = `<div class="text-red-600 font-bold"><i class="fas fa-exclamation-triangle mr-1"></i> ${escapeBibHtml(err.message)}</div>`;
        }
    }
}

async function startBibImport() {
    if (!parsedBibImportRows.length) return;
    const startBtn = document.getElementById('btn-start-bib-import');
    const progressEl = document.getElementById('bib-upload-progress');
    const barEl = document.getElementById('bib-upload-progress-bar');
    const pctEl = document.getElementById('bib-upload-pct');
    const statusEl = document.getElementById('bib-upload-status');

    if (startBtn) startBtn.disabled = true;
    if (progressEl) progressEl.classList.remove('hidden');

    const chunkSize = 100;
    const total = parsedBibImportRows.length;
    let uploaded = 0;

    try {
        for (let i = 0; i < total; i += chunkSize) {
            const chunk = parsedBibImportRows.slice(i, i + chunkSize);
            const { error } = await supabaseClient
                .from('bib_expo_runners')
                .upsert(chunk, { onConflict: 'bib_number' });

            if (error) throw error;

            uploaded += chunk.length;
            const pct = Math.round((uploaded / total) * 100);
            if (barEl) barEl.style.width = `${pct}%`;
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (statusEl) statusEl.textContent = `Uploaded ${uploaded} of ${total} runners...`;
        }

        if (statusEl) statusEl.textContent = `Done! ${total} runners synced cleanly.`;
        await loadBibExpoRunners();
        setTimeout(() => {
            closeBibUploadModal();
            showBibSyncToast(`Imported ${total} runners from IQ301 sheet`);
        }, 600);
    } catch (err) {
        console.error('Import error:', err);
        if (statusEl) statusEl.textContent = `Error after ${uploaded} rows: ${err.message}`;
        alert('Upload failed: ' + err.message);
        if (startBtn) startBtn.disabled = false;
    }
}

function exportBibExpoCSV() {
    if (!bibExpoRunners.length) {
        alert('No BIB Expo data loaded to export.');
        return;
    }
    const headers = [
        'BIB Number', 'Status', 'Collected At', 'Collected By', 'Issued Desk',
        'Full Name', 'Bib Name', 'Race', 'T-Shirt Size',
        'Phone', 'Emergency Phone', 'Gender', 'DOB',
        'Running Group', 'Blood Group', 'Regn Ref', 'Email', 'Notes'
    ];
    const csvEscape = (v) => {
        const s = v === null || v === undefined ? '' : String(v);
        if (s.includes('"') || s.includes(',') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };
    const lines = [headers.join(',')];
    bibExpoRunners.forEach(r => {
        const collectedInfo = parseBibCollectedBy(r.bib_collected_by);
        lines.push([
            r.bib_number,
            r.bib_collected ? 'COLLECTED' : 'PENDING',
            r.bib_collected_at ? formatCollectedTime(r.bib_collected_at) : '',
            collectedInfo.collector,
            collectedInfo.desk,
            r.full_name,
            r.bib_name || '',
            r.race,
            r.tshirt_size || '',
            r.phone || '',
            r.emergency_phone || '',
            r.gender || '',
            r.dob || '',
            r.running_group || '',
            r.blood_group || '',
            r.regn_ref || '',
            r.email || '',
            r.notes || ''
        ].map(csvEscape).join(','));
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ECIL_BIB_Expo_Status_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

