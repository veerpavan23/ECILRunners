// Initialize AOS
AOS.init({
    once: true,
    offset: 50,
});

// Scroll Track Logic
const scrollTrack = document.getElementById('scroll-track');
const scrollRunner = document.getElementById('scroll-runner');
const sections = document.querySelectorAll('section');
const navLinks = document.querySelectorAll('.nav-link');

const runnerHud = document.getElementById('runner-hud');
const hudPace = document.getElementById('hud-pace');
const hudDist = document.getElementById('hud-dist');
const hudHr = document.getElementById('hud-hr');
let isScrollingTimeout;
const runnerIcon = document.getElementById('runner-icon');
const runnerGif = document.getElementById('runner-gif');
const runnerCanvas = document.getElementById('runner-canvas');
const ctx = runnerCanvas ? runnerCanvas.getContext('2d') : null;

let cachedDocHeight = Math.max(
    document.body.scrollHeight, document.documentElement.scrollHeight,
    document.body.offsetHeight, document.documentElement.offsetHeight,
    document.body.clientHeight, document.documentElement.clientHeight
) - window.innerHeight;

// Update doc height precisely using ResizeObserver to catch lazy loaded content and AOS changes
const resizeObserver = new ResizeObserver(() => {
    cachedDocHeight = Math.max(
        document.body.scrollHeight, document.documentElement.scrollHeight,
        document.body.offsetHeight, document.documentElement.offsetHeight,
        document.body.clientHeight, document.documentElement.clientHeight
    ) - window.innerHeight;
});
resizeObserver.observe(document.body);
window.addEventListener('resize', () => {
    cachedDocHeight = Math.max(
        document.body.scrollHeight, document.documentElement.scrollHeight,
        document.body.offsetHeight, document.documentElement.offsetHeight,
        document.body.clientHeight, document.documentElement.clientHeight
    ) - window.innerHeight;
});


function updateScroll() {
    // Progress Bar & Celestial Parallax (Consolidated in single 60fps frame)
    const scrollTop = window.scrollY;
    const docHeight = cachedDocHeight || 1;
    let scrollPercent = scrollTop / docHeight;
    if (isNaN(scrollPercent)) scrollPercent = 0;
    scrollPercent = Math.max(0, Math.min(1, scrollPercent));

    // Parallax Sun & Moon Arc (Integrated directly to prevent layout thrashing)
    const arcProgress = Math.sin(scrollPercent * Math.PI);
    const screenWidth = window.innerWidth;
    const runnerCenterX = (scrollPercent * (screenWidth - 48)) + 24;
    const sunX = runnerCenterX - (screenWidth / 2);
    const xPosCalc = 'calc(-50% + ' + sunX + 'px)';
    const baseY = 45;
    const yPosPx = baseY - (arcProgress * (window.innerHeight * 0.65));

    document.documentElement.style.setProperty('--arc-progress', arcProgress);
    document.documentElement.style.setProperty('--arc-x', runnerCenterX + 'px');
    document.documentElement.style.setProperty('--moon-y', yPosPx + 'px');

    const sun = document.getElementById('the-sun');
    const moon = document.getElementById('the-moon');
    const transformStr = 'translate(' + xPosCalc + ', ' + yPosPx + 'px)';
    if (sun) sun.style.transform = transformStr;
    if (moon) moon.style.transform = transformStr;
    if(scrollTrack && scrollRunner) {
        scrollTrack.style.transform = 'scaleX(' + scrollPercent + ')';
        scrollTrack.style.transformOrigin = 'left';
        
        // Prevent runner from going off-screen.
        const screenWidth = window.innerWidth;
        const maxScrollX = screenWidth - 48;
        const currentX = scrollPercent * maxScrollX;
        scrollRunner.style.transform = 'translate3d(' + currentX + 'px, 0, 0)';
        scrollRunner.style.left = '0';
        
        let velocity = Math.abs(scrollTop - (window.lastScrollTop || 0));

        if (runnerIcon) {
            if (velocity > 0) {
                if (runnerGif && runnerCanvas) {
                    runnerGif.classList.remove('hidden');
                    runnerCanvas.classList.add('hidden');
                }
            }
            
            // Flip runner based on direction
            if (scrollPercent >= 0.99) {
                runnerIcon.style.transform = 'scaleX(-1)';
            } else if (scrollPercent <= 0.01) {
                runnerIcon.style.transform = 'scaleX(1)';
            } else if (scrollTop > (window.lastScrollTop || 0)) {
                runnerIcon.style.transform = 'scaleX(1)';
            } else if (scrollTop < (window.lastScrollTop || 0)) {
                runnerIcon.style.transform = 'scaleX(-1)';
            }
        }

        // HUD Logic
        if (runnerHud) {
            // Only show HUD when actively running between start and finish
            if (scrollPercent > 0.01 && scrollPercent < 0.99) {
                runnerHud.style.opacity = '1';
            } else {
                runnerHud.style.opacity = '0';
            }
            
            // Prevent HUD from going off-screen left/right
        const screenWidth = window.innerWidth;
        const maxScrollX = screenWidth - 48;
        const currentX = scrollPercent * maxScrollX;
        let screenX = 24 + currentX;
            let hudShift = 0;
            if (screenX < 100) hudShift = 100 - screenX; // 100px buffer for left edge
            if (screenX > window.innerWidth - 100) hudShift = (window.innerWidth - 100) - screenX; // 100px buffer for right edge
        runnerHud.style.left = '0';
            runnerHud.style.transform = 'translate3d(calc(' + currentX + 'px - 50% + 24px + ' + hudShift + 'px), -10px, 0)';
            
            // Distance (Assume page is a 10k run)
            let currentDist = (scrollPercent * 10).toFixed(1);
            if (hudDist) {
                hudDist.innerText = currentDist;
            }

            // Pace (changes based on scroll speed)
            let currentPaceStr = "5:30";
            if (hudPace) {
                let paceMinutes = Math.max(3, 8 - (velocity * 0.05));
                let paceSeconds = Math.floor((paceMinutes % 1) * 60).toString().padStart(2, '0');
                currentPaceStr = `${Math.floor(paceMinutes)}:${paceSeconds}`;
                hudPace.innerText = currentPaceStr;
            }

            // Heart Rate
            if (hudHr) {
                let targetHr = Math.min(180, 72 + (velocity * 2));
                let currentHr = parseFloat(hudHr.innerText) || 72;
                hudHr.innerText = Math.floor(currentHr + (targetHr - currentHr) * 0.1);
            }
            
            // Strava Card Updates
            const stravaCard = document.getElementById('strava-card');
            if (stravaCard) {
                if (scrollPercent >= 0.99) {
                    if (!window.stravaClosed) {
                        // Update Strava Stats right before showing
                        document.getElementById('strava-dist').innerText = currentDist;
                        document.getElementById('strava-pace').innerText = currentPaceStr;
                        
                        // Rough time calculation
                        let pMin = parseInt(currentPaceStr.split(':')[0]);
                        let pSec = parseInt(currentPaceStr.split(':')[1]);
                        let totalSeconds = (pMin * 60 + pSec) * parseFloat(currentDist);
                        let tMin = Math.floor(totalSeconds / 60);
                        let tSec = Math.floor(totalSeconds % 60);
                        document.getElementById('strava-time').innerText = `${tMin}m ${tSec}s`;
                        
                        stravaCard.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-8');
                        stravaCard.classList.add('opacity-100', 'pointer-events-auto', 'translate-y-0');
                    }
                } else {
                    // Reset closed state when user scrolls back up
                    window.stravaClosed = false;
                    stravaCard.classList.add('opacity-0', 'pointer-events-none', 'translate-y-8');
                    stravaCard.classList.remove('opacity-100', 'pointer-events-auto', 'translate-y-0');
                }
            }
        }
        
        window.lastScrollTop = scrollTop;
    }

    // Active Nav Link
    let current = '';
    sections.forEach(section => {
        const sectionTop = section.offsetTop;
        const sectionHeight = section.clientHeight;
        if (pageYOffset >= (sectionTop - sectionHeight / 3)) {
            current = section.getAttribute('id');
        }
    });

    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href').includes(current)) {
            link.classList.add('active');
        }
    });
}

// Handle Strava Close Button
const closeStravaBtn = document.getElementById('close-strava');
if (closeStravaBtn) {
    closeStravaBtn.addEventListener('click', () => {
        window.stravaClosed = true;
        const stravaCard = document.getElementById('strava-card');
        if (stravaCard) {
            stravaCard.classList.add('opacity-0', 'pointer-events-none', 'translate-y-8');
            stravaCard.classList.remove('opacity-100', 'pointer-events-auto', 'translate-y-0');
        }
    });
}

let ticking = false;
window.addEventListener('scroll', () => {
    if (!ticking) {
        window.requestAnimationFrame(() => {
            updateScroll();
            ticking = false;
        });
        ticking = true;
    }
    
    // Clear the timeout throughout the scroll
    window.clearTimeout(isScrollingTimeout);

    // Set a timeout to run after scrolling ends
    isScrollingTimeout = setTimeout(function() {
        if (runnerGif && runnerCanvas) {
            if(ctx) { 
                runnerCanvas.width = runnerGif.clientWidth || 38; 
                runnerCanvas.height = runnerGif.clientHeight || 38; 
                ctx.clearRect(0,0,runnerCanvas.width,runnerCanvas.height); 
                ctx.drawImage(runnerGif, 0, 0, runnerCanvas.width, runnerCanvas.height); 
            }
            runnerGif.classList.add('hidden');
            runnerCanvas.classList.remove('hidden');
        }
        if (hudHr) {
            hudHr.innerText = '72'; // Reset HR
        }
    }, 150);
});

window.addEventListener('resize', updateScroll);


// Hero Particle Canvas
const canvas = document.getElementById('particleCanvas');
if (canvas) {
    const ctx = canvas.getContext('2d');
    let particlesArray = [];

    function initCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    window.addEventListener('resize', initCanvas);
    initCanvas();

    class Particle {
        constructor() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            this.size = Math.random() * 2 + 0.1;
            this.speedX = Math.random() * 1 - 0.5;
            this.speedY = Math.random() * 1 - 0.5;
            const colors = ['#F97316', '#FF9A44', '#f3f4f6', '#e5e7eb', '#d1d5db'];
            this.color = colors[Math.floor(Math.random() * colors.length)];
        }
        update() {
            this.x += this.speedX;
            this.y += this.speedY;

            if (this.x > canvas.width) this.x = 0;
            if (this.x < 0) this.x = canvas.width;
            if (this.y > canvas.height) this.y = 0;
            if (this.y < 0) this.y = canvas.height;
        }
        draw() {
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function initParticles() {
        particlesArray = [];
        let numberOfParticles = (canvas.width * canvas.height) / 10000;
        for (let i = 0; i < numberOfParticles; i++) {
            particlesArray.push(new Particle());
        }
    }

    function animateParticles() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < particlesArray.length; i++) {
            particlesArray[i].update();
            particlesArray[i].draw();
        }
        requestAnimationFrame(animateParticles);
    }

    initParticles();
    animateParticles();
}



// Initial draw






function freezeRunner() {
    if (runnerGif && runnerCanvas) {
        runnerGif.classList.add('hidden');
        if(ctx) { 
            runnerCanvas.width = runnerGif.width || 38; 
            runnerCanvas.height = runnerGif.height || 38; 
            ctx.clearRect(0,0,runnerCanvas.width,runnerCanvas.height); 
            ctx.drawImage(runnerGif, 0, 0, runnerCanvas.width, runnerCanvas.height); 
        } 
        runnerCanvas.classList.remove('hidden');
    }
}

if (runnerGif) {
    if (runnerGif.complete) {
        freezeRunner();
    } else {
        runnerGif.addEventListener('load', freezeRunner);
    }
}

// --- SUPABASE INTEGRATION ---
const SUPABASE_URL = 'https://cvehhriirejuffbrowkr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN2ZWhocmlpcmVqdWZmYnJvd2tyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA2NjIzMDEsImV4cCI6MjEwNjIzODMwMX0.FKnvc0Xj66_VWRbeWOWChG7SSmjjPyxNyHNJmX0E8qA';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Robust Event Date Helper: parses various formats like "October 4th, 2026 5AM", "2026-10-15", etc.
function parseEventDate(dateStr) {
    if (!dateStr) return null;
    try {
        // Strip out ordinal suffixes (1st, 2nd, 3rd, 4th, etc.)
        let clean = dateStr.replace(/(\d+)(st|nd|rd|th)/gi, '$1').trim();
        // Remove trailing timing words like "5AM", "6:00 AM", etc. if present for date parsing
        let parsed = new Date(clean);
        if (!isNaN(parsed.getTime())) {
            return parsed;
        }
        // Try extracting month and day
        let match = clean.match(/([a-zA-Z]+)\s+(\d{1,2})(?:,?\s*(\d{4}))?/i);
        if (match) {
            let year = match[3] || new Date().getFullYear();
            let fallback = new Date(`${match[1]} ${match[2]}, ${year}`);
            if (!isNaN(fallback.getTime())) return fallback;
        }
    } catch (e) {
        console.warn("Date parse error:", e);
    }
    return null;
}

function isEventCompleted(dateStr) {
    let d = parseEventDate(dateStr);
    if (!d) return false;
    let now = new Date();
    // End of the event day (23:59:59) so morning runs stay valid throughout that day
    let eventDayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
    return now.getTime() > eventDayEnd.getTime();
}

let allEventsCache = [];

async function loadLiveEvents() {
    const container = document.getElementById('events-container');
    if (!container) return;

    try {
        const { data: { user } } = await supabaseClient.auth.getUser();
        
        // Fetch all events
        const { data: events, error: eventsError } = await supabaseClient
            .from('events')
            .select('*')
            .order('created_at', { ascending: false });
            
        if (eventsError) throw eventsError;
        allEventsCache = events || [];
        
        let userRegistrations = {};
        if (user) {
            const { data: regs } = await supabaseClient
                .from('event_registrations')
                .select('event_id, status')
                .eq('user_id', user.id);
            if (regs) {
                regs.forEach(r => {
                    userRegistrations[r.event_id] = r.status;
                });
            }
        }
        
        // Dedicated flagship Run Jaathara event configuration
        // Dedicated flagship Run Jaathara event configuration
        const runJaatharaEvent = {
            id: 'run-jaathara-2026',
            title: 'Run Jaathara 2026',
            date: 'December 6th, 2026 5:30 AM',
            location: 'Sreenidhi Inst of Science & Tech, Ghatkesar',
            price: '₹499 (5K) • ₹699 (10K) • ₹799 (21K)',
            description: 'Run Jaathara Retro Edition! Run Together, Celebrate Community, Revisit Good Old Days. Includes T-Shirt, Finisher Medal, Breakfast, Goodie Bag & More.',
            image_url: 'assets/run_jaathara_2026_poster.jpg',
            registration_url: 'https://ecilrunners.iq301.in/',
            is_flagship: true
        };

        // Combine DB events and ensure Run Jaathara 2026 is present at the front
        let allList = (events || []).filter(e => !e.title?.toLowerCase().includes('run jaathara'));
        allList.unshift(runJaatharaEvent);
        allEventsCache = allList;

        // Filter UPCOMING events (Flagship Run Jaathara 2026 is permanently marked upcoming)
        const upcomingEvents = allList.filter(ev => ev.is_flagship || !isEventCompleted(ev.date));
        
        if (upcomingEvents.length > 0) {
            container.innerHTML = upcomingEvents.slice(0, 3).map(ev => {
                const regStatus = userRegistrations[ev.id];
                const isRegistered = !!regStatus;
                const completed = isEventCompleted(ev.date);
                const regUrl = ev.registration_url || (ev.title?.toLowerCase().includes('run jaathara') ? 'https://ecilrunners.iq301.in/' : null);
                
                let buttonHtml = '';
                if (completed) {
                    buttonHtml = `<button disabled class="bg-gray-200 dark:bg-gray-800 text-gray-500 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"><i class="fas fa-flag-checkered text-[#F97316]"></i> Completed</button>`;
                } else if (regUrl) {
                    buttonHtml = `<button onclick="openRegistrationsClosedModal()" class="bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-sm flex items-center gap-2 cursor-pointer"><i class="fas fa-ban text-red-500"></i> Registrations Closed</button>`;
                } else if (isRegistered) {
                    buttonHtml = `<button disabled class="bg-green-500 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-1.5"><i class="fas fa-check"></i> Registered</button>`;
                } else {
                    buttonHtml = `<button onclick="rsvpForEvent('${ev.id}', this)" class="bg-[#F97316] text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#ea580c] transition-colors cursor-pointer">RSVP</button>`;
                }

                const imageSrc = (ev.image_url && ev.image_url.includes('run_jaathara')) 
                    ? 'assets/run_jaathara_2026_card.jpg?v=20261020_v3' 
                    : (ev.image_url || 'assets/events_marathon.jpg');

                return `
                <div class="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-lg border border-gray-100 dark:border-gray-700 hover:-translate-y-2 transition-all duration-300 group flex flex-col justify-between">
                    <div>
                        <div class="relative aspect-video overflow-hidden bg-[#FDF5E6] dark:bg-gray-900">
                            <img src="${imageSrc}" alt="${ev.title}" class="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500">
                            <div class="absolute top-4 right-4 bg-[#F97316] text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide shadow-md">
                                ${ev.date}
                            </div>
                        </div>
                        <div class="p-6">
                            <div class="flex items-center gap-2 text-sm text-[#F97316] font-bold mb-3">
                                <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                                <span class="uppercase tracking-wider text-xs line-clamp-1">${ev.location}</span>
                            </div>
                            <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-2">${ev.title}</h3>
                            <p class="text-gray-600 dark:text-gray-300 text-sm mb-4 line-clamp-2">${ev.description || 'Join us for this amazing ECIL Runners event. See you at the starting line!'}</p>
                        </div>
                    </div>
                    <div class="px-6 pb-6">
                        <div class="flex justify-between items-center pt-4 border-t border-gray-100 dark:border-gray-700">
                            <span class="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">${ev.price || 'FREE'}</span>
                            ${buttonHtml}
                        </div>
                    </div>
                </div>
                `;
            }).join('');
        } else {
            // When all current events are completed, display clean schedule placeholder
            container.innerHTML = `
                <div class="col-span-full bg-white/60 dark:bg-gray-800/60 rounded-3xl p-12 text-center border border-gray-200 dark:border-gray-700 backdrop-blur-md">
                    <div class="w-16 h-16 rounded-full bg-orange-100 dark:bg-orange-950/50 text-[#F97316] flex items-center justify-center text-2xl mx-auto mb-4">
                        <i class="fas fa-calendar-check"></i>
                    </div>
                    <h4 class="text-xl font-bold text-gray-900 dark:text-white mb-2 font-syncopate">Next Runs Being Scheduled!</h4>
                    <p class="text-gray-500 text-sm max-w-md mx-auto mb-6">Our past runs have concluded! The race directors are finalizing the upcoming Sunday route and hill challenges.</p>
                    <button onclick="openCalendarModal()" class="bg-[#F97316] text-white px-6 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider hover:bg-orange-600 transition-colors">
                        View Past & Complete Calendar
                    </button>
                </div>
            `;
        }
    } catch (err) {
        console.error("Failed to fetch live events from DB, using resilient local flagship event:", err);
        // Fallback: Ensure flagship event is permanently rendered even if database returns 402
        if (container) {
            container.innerHTML = `
            <div class="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-lg border border-gray-100 dark:border-gray-700 hover:-translate-y-2 transition-all duration-300 group flex flex-col justify-between">
                <div>
                    <div class="relative aspect-video overflow-hidden bg-[#FDF5E6] dark:bg-gray-900">
                        <img src="assets/run_jaathara_2026_card.jpg?v=20261020_v3" alt="Run Jaathara 2026" class="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500">
                        <div class="absolute top-4 right-4 bg-[#F97316] text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide shadow-md">
                            December 6th, 2026 5:30 AM
                        </div>
                    </div>
                    <div class="p-6">
                        <div class="flex items-center gap-2 text-sm text-[#F97316] font-bold mb-3">
                            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                            <span class="uppercase tracking-wider text-xs line-clamp-1">Sreenidhi Inst of Science &amp; Tech, Ghatkesar</span>
                        </div>
                        <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-2">Run Jaathara 2026</h3>
                        <p class="text-gray-600 dark:text-gray-300 text-sm mb-4 line-clamp-2">Run Jaathara Retro Edition! Run Together, Celebrate Community, Revisit Good Old Days. Includes T-Shirt, Finisher Medal, Breakfast, Goodie Bag &amp; More.</p>
                    </div>
                </div>
                <div class="px-6 pb-6">
                    <div class="flex justify-between items-center pt-4 border-t border-gray-100 dark:border-gray-700">
                        <span class="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">₹499 (5K) • ₹699 (10K) • ₹799 (21K)</span>
                        <button onclick="openRegistrationsClosedModal()" class="bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-sm flex items-center gap-2 cursor-pointer"><i class="fas fa-ban text-red-500"></i> Registrations Closed</button>
                    </div>
                </div>
            </div>`;
        }
    }
}

// Complete Calendar Modal Logic
async function openCalendarModal() {
    const modal = document.getElementById('calendar-modal');
    if (!modal) return;
    
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
    }, 10);
    
    renderCalendarEvents('all');
}

function closeCalendarModal() {
    const modal = document.getElementById('calendar-modal');
    if (!modal) return;
    modal.classList.add('opacity-0');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);
}

function filterCalendar(type) {
    ['all', 'upcoming', 'past'].forEach(t => {
        const tab = document.getElementById(`cal-tab-${t}`);
        if (tab) {
            if (t === type) {
                tab.className = "text-[#F97316] border-b-2 border-[#F97316] pb-1";
            } else {
                tab.className = "text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 pb-1";
            }
        }
    });
    renderCalendarEvents(type);
}

async function renderCalendarEvents(filterType = 'all') {
    const content = document.getElementById('calendar-modal-content');
    if (!content) return;
    
    content.innerHTML = '<p class="text-center text-sm text-gray-400 py-8"><i class="fas fa-spinner fa-spin mr-2"></i> Loading calendar...</p>';
    
    let events = allEventsCache;
    if (!events || events.length === 0) {
        const { data } = await supabaseClient.from('events').select('*').order('created_at', { ascending: false });
        events = data || [];
        allEventsCache = events;
    }
    
    const { data: { user } } = await supabaseClient.auth.getUser();
    let userRegistrations = {};
    if (user) {
        const { data: regs } = await supabaseClient.from('event_registrations').select('event_id, status').eq('user_id', user.id);
        if (regs) {
            regs.forEach(r => { userRegistrations[r.event_id] = r.status; });
        }
    }

    let filtered = events.filter(ev => {
        const completed = ev.is_flagship ? false : isEventCompleted(ev.date);
        if (filterType === 'upcoming') return !completed;
        if (filterType === 'past') return completed;
        return true;
    });

    if (filtered.length === 0) {
        content.innerHTML = `<p class="text-center text-gray-400 py-10 text-sm">No events found under this category.</p>`;
        return;
    }

    content.innerHTML = filtered.map(ev => {
        const completed = isEventCompleted(ev.date);
        const regStatus = userRegistrations[ev.id];
        
        let statusBadge = '';
        const regUrl = ev.registration_url || (ev.title?.toLowerCase().includes('run jaathara') ? 'https://ecilrunners.iq301.in/' : null);

        if (completed) {
            statusBadge = `<span class="bg-gray-100 dark:bg-gray-800 text-gray-500 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1"><i class="fas fa-check-circle text-gray-400"></i> Event Completed</span>`;
        } else if (regUrl) {
            statusBadge = `<button onclick="openRegistrationsClosedModal()" class="bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"><i class="fas fa-ban text-red-500"></i> Closed</button>`;
        } else if (regStatus === 'attended') {
            statusBadge = `<span class="bg-green-100 text-green-700 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1"><i class="fas fa-award"></i> Attended</span>`;
        } else if (regStatus === 'registered') {
            statusBadge = `<span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1"><i class="fas fa-ticket-alt"></i> Registered</span>`;
        } else {
            statusBadge = `<button onclick="rsvpForEvent('${ev.id}', this)" class="bg-[#F97316] text-white px-4 py-1.5 rounded-lg text-xs font-bold hover:bg-orange-600 transition-colors cursor-pointer">RSVP Now</button>`;
        }

        const isPoster = ev.image_url && ev.image_url.includes('run_jaathara');
        const thumbClass = isPoster ? "w-16 h-20 rounded-xl object-contain bg-stone-900 p-0.5 shrink-0 border border-gray-700" : "w-16 h-16 rounded-xl object-cover shrink-0";

        return `
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 hover:border-gray-300 transition-colors">
                <div class="flex items-center gap-4">
                    <img src="${ev.image_url || 'assets/events_marathon.jpg'}" class="${thumbClass}">
                    <div>
                        <div class="flex items-center gap-2 mb-1">
                            <span class="text-xs font-bold text-[#F97316] uppercase tracking-wider">${ev.date}</span>
                            <span class="text-gray-300 dark:text-gray-700">&bull;</span>
                            <span class="text-xs text-gray-500 font-medium">${ev.location}</span>
                        </div>
                        <h4 class="font-bold text-base text-gray-900 dark:text-white">${ev.title}</h4>
                        <p class="text-xs text-gray-500 line-clamp-1">${ev.description || 'ECIL Runners Community Event'}</p>
                    </div>
                </div>
                <div class="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-gray-200 dark:border-gray-700">
                    <span class="font-bold text-sm text-gray-800 dark:text-gray-200">${ev.price || 'FREE'}</span>
                    ${statusBadge}
                </div>
            </div>
        `;
    }).join('');
}

// In-Website WhatsApp Interactive Chat Logic
function toggleWhatsAppChat() {
    const win = document.getElementById('whatsapp-chat-window');
    if (!win) return;
    if (win.classList.contains('hidden')) {
        win.classList.remove('hidden');
        const input = document.getElementById('whatsapp-input');
        if (input) input.focus();
    } else {
        win.classList.add('hidden');
    }
}

function setWhatsAppPrompt(text) {
    const input = document.getElementById('whatsapp-input');
    if (input) {
        input.value = text;
        sendWhatsAppMessage();
    }
}

function sendWhatsAppMessage() {
    const input = document.getElementById('whatsapp-input');
    const msg = input ? input.value.trim() : '';
    if (!msg) return;
    
    // Official Community WhatsApp helpline number (Can be configured anytime)
    const phone = window.ENV_WHATSAPP_NUMBER || "919999999999";
    const encoded = encodeURIComponent(msg);
    const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encoded}`;
    
    // Open seamlessly in a centered chat popup or tab
    window.open(url, '_blank');
    if (input) input.value = '';
    toggleWhatsAppChat();
}

// Load events when page loads
document.addEventListener('DOMContentLoaded', () => { loadLiveEvents(); loadLiveGallery(); loadLiveMerch(); });


// Helper to resolve optimized local asset for gallery and merch images
function resolveOptimizedImageUrl(url, folder = 'gallery') {
    if (!url) return '';
    // If it's already a local relative path, return it directly
    if (url.startsWith('assets/')) return url;
    // If it's a Supabase storage URL, map to the local optimized asset
    if (url.includes('supabase.co/storage/v1/object/public/images/')) {
        const parts = url.split('/');
        const filename = parts[parts.length - 1].split('?')[0];
        return `assets/${folder}/${filename}`;
    }
    return url;
}

async function loadLiveGallery() {
    const container = document.getElementById('gallery-container');
    if (!container) return;

    try {
        const { data, error } = await supabaseClient.from('gallery').select('*').order('order_index', { ascending: true }).order('created_at', { ascending: false });
        if (error) throw error;
        
        if (data && data.length > 0) {
            // Group by album name and resolve local optimized URLs
            const albums = {};
            data.forEach(photo => {
                if (!albums[photo.album_name]) albums[photo.album_name] = [];
                const localUrl = resolveOptimizedImageUrl(photo.image_url, 'gallery');
                albums[photo.album_name].push(localUrl);
            });

            const albumKeys = Object.keys(albums);

            let slidesHtml = albumKeys.map((albumName, index) => `
                <div class="swiper-slide w-80 sm:w-96">
                    <div class="relative group rounded-2xl overflow-hidden shadow-2xl aspect-[3/4] album-card cursor-pointer" data-album-id="${index}">
                        <img src="${albums[albumName][0]}" class="album-img absolute inset-0 w-full h-full object-cover transition-opacity duration-1000">
                        <img src="" class="album-img-next absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-1000">
                        <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent z-10">
                            <div class="absolute bottom-8 left-6 right-6 text-white text-center">
                                <p class="font-bold text-2xl tracking-wide mb-2">${albumName}</p>
                                <p class="text-xs text-gray-300 uppercase tracking-widest">${albums[albumName].length} Photos</p>
                            </div>
                        </div>
                    </div>
                </div>
            `).join('');

            // Force enough slides for an infinite loop if there are only a few albums
            if (albumKeys.length > 0 && albumKeys.length < 6) {
                slidesHtml = slidesHtml + slidesHtml + slidesHtml + slidesHtml + slidesHtml;
            }
            container.innerHTML = slidesHtml;

            // Initialize Swiper for 3D Coverflow
            new Swiper('.gallery-swiper', {
                effect: 'coverflow',
                grabCursor: true,
                centeredSlides: true,
                slidesPerView: 'auto',
                coverflowEffect: {
                    rotate: 0,
                    stretch: -60,
                    depth: 400,
                    modifier: 1,
                    slideShadows: true
                },
                navigation: {
                    nextEl: '.swiper-button-next',
                    prevEl: '.swiper-button-prev',
                },
                loop: true
            });

            // Handle automatic photo crossfading within each album
            document.querySelectorAll('.album-card').forEach(card => {
                const albumId = parseInt(card.getAttribute('data-album-id'));
                const photos = albums[albumKeys[albumId]];
                
                if (photos.length > 1) {
                    let currentIndex = 0;
                    const img1 = card.querySelector('.album-img');
                    const img2 = card.querySelector('.album-img-next');
                    let showingImg1 = true;

                    setInterval(() => {
                        currentIndex = (currentIndex + 1) % photos.length;
                        const nextPhoto = photos[currentIndex];

                        if (showingImg1) {
                            img2.src = nextPhoto;
                            img2.classList.remove('opacity-0');
                            img1.classList.add('opacity-0');
                        } else {
                            img1.src = nextPhoto;
                            img1.classList.remove('opacity-0');
                            img2.classList.add('opacity-0');
                        }
                        showingImg1 = !showingImg1;
                    }, 3000 + (Math.random() * 2000));
                }
            });

            // Handle Lightbox opening
            let lightboxSwiper = null;
            document.querySelectorAll('.album-card').forEach(card => {
                card.addEventListener('click', () => {
                    const albumId = parseInt(card.getAttribute('data-album-id'));
                    const albumName = albumKeys[albumId];
                    const photos = albums[albumName];
                    
                    document.getElementById('lightbox-title').textContent = albumName;
                    
                    const lbContainer = document.getElementById('lightbox-container');
                    lbContainer.innerHTML = photos.map(url => `
                        <div class="swiper-slide flex items-center justify-center p-4">
                            <img src="${url}" class="max-w-full max-h-full object-contain rounded-lg shadow-2xl">
                        </div>
                    `).join('');
                    
                    const lb = document.getElementById('lightbox');
                    lb.classList.remove('hidden');
                    void lb.offsetWidth; // Force reflow
                    lb.classList.remove('opacity-0');
                    
                    if (lightboxSwiper) lightboxSwiper.destroy(true, true);
                    
                    lightboxSwiper = new Swiper('.lightbox-swiper', {
                        navigation: {
                            nextEl: '.lightbox-swiper .swiper-button-next',
                            prevEl: '.lightbox-swiper .swiper-button-prev',
                        },
                        keyboard: {
                            enabled: true,
                        },
                        loop: photos.length > 1,
                        grabCursor: true,
                        spaceBetween: 30
                    });
                });
            });
            
            // Close Lightbox
            document.getElementById('lightbox-close').addEventListener('click', () => {
                const lb = document.getElementById('lightbox');
                lb.classList.add('opacity-0');
                setTimeout(() => lb.classList.add('hidden'), 300);
            });
            
            // Close Lightbox on ESC key
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    document.getElementById('lightbox-close').click();
                }
            });
        }
    } catch (err) {
        console.error("Failed to fetch live gallery:", err);
    }
}

async function loadLiveMerch() {
    const container = document.getElementById('merch-container');
    if (!container) return;

    try {
        const { data, error } = await supabaseClient.from('merch').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        
        if (data && data.length > 0) {
            // Group merch by category
            const categories = {};
            data.forEach(mc => {
                const cat = mc.category || 'General';
                if (!categories[cat]) categories[cat] = [];
                categories[cat].push(mc);
            });

            // We will replace the container's parent innerHTML to inject category headers
            let html = '';
            for (const [catName, items] of Object.entries(categories)) {
                html += `
                    <div class="mb-16">
                        <h3 class="text-3xl font-syncopate font-bold text-gray-900 mb-8 border-b-2 border-gray-100 pb-4">${catName}</h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                            ${items.map(mc => {
                                const rawImages = mc.images && mc.images.length > 0 ? mc.images : [mc.image_url || 'assets/merch_tshirt.jpg'];
                                const images = rawImages.map(img => resolveOptimizedImageUrl(img, 'merch'));
                                return `
                                <div class="bg-gray-50 dark:bg-gray-900 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-xl transition-shadow duration-300 relative group">
                                    <div class="absolute top-3 left-3 z-10">
                                        <span class="bg-red-600 text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                                            <i class="fas fa-ban text-[9px]"></i> Sold Out
                                        </span>
                                    </div>
                                    <div class="swiper product-swiper w-full h-72 bg-white dark:bg-gray-800 relative">
                                        <div class="swiper-wrapper">
                                            ${images.map(img => `
                                                <div class="swiper-slide flex items-center justify-center p-6">
                                                    <img src="${img}" class="max-h-full max-w-full object-contain hover:scale-105 transition-transform duration-500 opacity-90">
                                                </div>
                                            `).join('')}
                                        </div>
                                        ${images.length > 1 ? '<div class="swiper-pagination !bottom-2"></div>' : ''}
                                    </div>
                                    <div class="p-6">
                                        <div class="flex justify-between items-start mb-2 gap-2">
                                            <h3 class="text-lg font-bold text-gray-900 dark:text-white leading-tight">${mc.title}</h3>
                                            <span class="text-gray-400 font-bold text-lg whitespace-nowrap line-through">${mc.price}</span>
                                        </div>
                                        <div class="flex items-center justify-between mb-6">
                                            <p class="text-sm text-gray-500 dark:text-gray-400">Sizes: ${mc.sizes}</p>
                                            <span class="text-[10px] font-bold uppercase tracking-wider text-red-600 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-2 py-0.5 rounded-full">Sold Out</span>
                                        </div>
                                        <button disabled class="w-full bg-gray-200 dark:bg-gray-800 text-gray-400 dark:text-gray-500 py-3 rounded-xl font-bold tracking-wide cursor-not-allowed flex items-center justify-center gap-2 border border-gray-300 dark:border-gray-700 shadow-none select-none transition-colors" title="Merchandise is currently sold out">
                                            <i class="fas fa-lock text-xs"></i> Sold Out
                                        </button>
                                    </div>
                                </div>
                                `
                            }).join('')}
                        </div>
                    </div>
                `;
            }
            
            container.innerHTML = html;

            // Initialize the mini product swipers
            new Swiper('.product-swiper', {
                pagination: {
                    el: '.swiper-pagination',
                    clickable: true,
                },
                grabCursor: true,
                nested: true // Important if inside another swiper, but safe to add anyway
            });
        }
} catch (err) { console.error("Failed to fetch live merch:", err); } }










// Mobile Menu Toggle
const mobileBtn = document.getElementById('mobile-menu-btn');
const mobileMenu = document.getElementById('mobile-menu');
if(mobileBtn && mobileMenu) {
    mobileBtn.addEventListener('click', () => {
        mobileMenu.classList.toggle('hidden');
    });
    
    // Close menu when clicking a link
    document.querySelectorAll('.mobile-link').forEach(link => {
        link.addEventListener('click', () => {
            mobileMenu.classList.add('hidden');
        });
    });
}






// Auto-fetch Strava Active Runners
async function loadStravaStats() {
    try {
        const res = await fetch('/api/strava');
        const data = await res.json();
        if (data.success && data.activeRunners) {
            const runnersEl = document.getElementById('stat-runners');
            if (runnersEl) {
                runnersEl.innerHTML = data.activeRunners + '<span class="text-[#F97316]">+</span>';
            }
        }
    } catch (err) {
        console.error('Failed to load Strava stats:', err);
    }
}
document.addEventListener('DOMContentLoaded', loadStravaStats);

// Dark Mode Toggle Logic
function updateThemeButtons(isDark) {
    const toggles = document.querySelectorAll('.theme-toggle-btn, #theme-toggle');
    toggles.forEach(btn => {
        const icon = btn.querySelector('i');
        if (icon) {
            icon.className = isDark ? 'fas fa-sun text-xl' : 'fas fa-moon text-xl';
        } else {
            btn.innerHTML = isDark ? '<i class="fas fa-sun text-xl"></i>' : '<i class="fas fa-moon text-xl"></i>';
        }
    });
}

function initTheme() {
    const isDark = document.documentElement.classList.contains('dark') || localStorage.getItem('theme') === 'dark';
    if (isDark) {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
    updateThemeButtons(isDark);
}

// Initial update on page load
initTheme();

// Event delegation on document ensures all current and future theme toggle buttons always work reliably
document.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('.theme-toggle-btn, #theme-toggle');
    if (!toggleBtn) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    document.documentElement.classList.toggle('dark');
    const isDark = document.documentElement.classList.contains('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    updateThemeButtons(isDark);
});
// Parallax logic consolidated directly into single 60fps updateScroll() frame









// ==========================================
// AUTHENTICATION LOGIC
// ==========================================
let currentUser = null;
let isSignUpMode = false;

// DOM Elements
const navLoginBtn = document.getElementById('nav-login-btn');
const navUserMenu = document.getElementById('nav-user-menu');
const navAvatar = document.getElementById('nav-avatar');
const navAvatarFallback = document.getElementById('nav-avatar-fallback');
const authModal = document.getElementById('auth-modal');
const authModalContent = document.getElementById('auth-modal-content');
const authClose = document.getElementById('auth-close');
const authForm = document.getElementById('auth-form');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authError = document.getElementById('auth-error');
const authSuccess = document.getElementById('auth-success');
const authSubmitBtn = document.getElementById('auth-submit-btn');
const authToggleMode = document.getElementById('auth-toggle-mode');
const authTogglePrefix = document.getElementById('auth-toggle-prefix');
const authTitle = document.getElementById('auth-title');
const authSubtitle = document.getElementById('auth-subtitle');
const navLogoutBtn = document.getElementById('nav-logout-btn');
const toggleAuthPasswordBtn = document.getElementById('toggle-auth-password');
const toggleAuthPasswordIcon = document.getElementById('toggle-auth-password-icon');
const authForgotBtn = document.getElementById('auth-forgot-btn');
const authPasswordContainer = document.getElementById('auth-password-container');
const forgotPasswordWrap = document.getElementById('forgot-password-wrap');
const authToggleContainer = document.getElementById('auth-toggle-container');

let isResetPasswordMode = false;

// Password visibility eye toggle
if (toggleAuthPasswordBtn && authPassword) {
    toggleAuthPasswordBtn.addEventListener('click', () => {
        const isPassword = authPassword.getAttribute('type') === 'password';
        authPassword.setAttribute('type', isPassword ? 'text' : 'password');
        if (toggleAuthPasswordIcon) {
            toggleAuthPasswordIcon.classList.toggle('fa-eye', !isPassword);
            toggleAuthPasswordIcon.classList.toggle('fa-eye-slash', isPassword);
        }
    });
}

// Reset UI state to standard login
function setSignInMode() {
    isSignUpMode = false;
    isResetPasswordMode = false;
    if(authTitle) authTitle.innerText = 'Welcome Back';
    if(authSubtitle) authSubtitle.innerText = 'Sign in to track your runs and register for events.';
    if(authSubmitBtn) authSubmitBtn.querySelector('span').innerText = 'Sign In';
    if(authTogglePrefix) authTogglePrefix.innerText = "Don't have an account?";
    if(authToggleMode) authToggleMode.innerText = 'Sign up';
    if(authPasswordContainer) authPasswordContainer.classList.remove('hidden');
    if(authPassword) authPassword.required = true;
    if(forgotPasswordWrap) forgotPasswordWrap.classList.remove('hidden');
    if(authToggleContainer) authToggleContainer.classList.remove('hidden');
    if(authError) authError.classList.add('hidden');
    if(authSuccess) authSuccess.classList.add('hidden');
}

function setSignUpMode() {
    isSignUpMode = true;
    isResetPasswordMode = false;
    if(authTitle) authTitle.innerText = 'Create Account';
    if(authSubtitle) authSubtitle.innerText = 'Join the ECIL Runners community today.';
    if(authSubmitBtn) authSubmitBtn.querySelector('span').innerText = 'Sign Up';
    if(authTogglePrefix) authTogglePrefix.innerText = 'Already have an account?';
    if(authToggleMode) authToggleMode.innerText = 'Sign in instead';
    if(authPasswordContainer) authPasswordContainer.classList.remove('hidden');
    if(authPassword) authPassword.required = true;
    if(forgotPasswordWrap) forgotPasswordWrap.classList.add('hidden');
    if(authToggleContainer) authToggleContainer.classList.remove('hidden');
    if(authError) authError.classList.add('hidden');
    if(authSuccess) authSuccess.classList.add('hidden');
}

function setResetPasswordMode() {
    isResetPasswordMode = true;
    isSignUpMode = false;
    if(authTitle) authTitle.innerText = 'Reset Password';
    if(authSubtitle) authSubtitle.innerText = 'Enter your registered email address to receive password reset instructions.';
    if(authSubmitBtn) authSubmitBtn.querySelector('span').innerText = 'Send Reset Link';
    if(authPasswordContainer) authPasswordContainer.classList.add('hidden');
    if(authPassword) authPassword.required = false;
    if(authToggleContainer) authToggleContainer.classList.remove('hidden');
    if(authTogglePrefix) authTogglePrefix.innerText = 'Remembered your password?';
    if(authToggleMode) authToggleMode.innerText = 'Back to Sign In';
    if(authError) authError.classList.add('hidden');
    if(authSuccess) authSuccess.classList.add('hidden');
}

// Forgot Password Click
if (authForgotBtn) {
    authForgotBtn.addEventListener('click', () => {
        setResetPasswordMode();
    });
}

// Open/Close Modal
function openAuthModal() {
    if(!authModal) return;
    setSignInMode();
    authModal.classList.remove('hidden');
    authModal.classList.add('flex');
    setTimeout(() => {
        authModal.classList.remove('opacity-0');
        if(authModalContent) authModalContent.classList.remove('scale-95');
    }, 10);
}

function closeAuthModal() {
    if(!authModal) return;
    authModal.classList.add('opacity-0');
    if(authModalContent) authModalContent.classList.add('scale-95');
    setTimeout(() => {
        authModal.classList.add('hidden');
        authModal.classList.remove('flex');
    }, 300);
}

if(navLoginBtn) navLoginBtn.addEventListener('click', openAuthModal);
if(authClose) authClose.addEventListener('click', closeAuthModal);
// Close modal when clicking outside
if(authModal) {
    authModal.addEventListener('click', (e) => {
        if(e.target === authModal) closeAuthModal();
    });
}

// Toggle Sign In / Sign Up
if(authToggleMode) {
    authToggleMode.addEventListener('click', (e) => {
        e.preventDefault();
        if (isResetPasswordMode) {
            setSignInMode();
        } else if (isSignUpMode) {
            setSignInMode();
        } else {
            setSignUpMode();
        }
    });
}

// Handle Form Submit
if(authForm) {
    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if(!supabaseClient) {
            authError.innerText = "Database connection error.";
            authError.classList.remove('hidden');
            return;
        }
        
        const email = authEmail.value.trim();
        const password = authPassword ? authPassword.value : '';
        
        authSubmitBtn.disabled = true;
        const originalText = authSubmitBtn.querySelector('span').innerText;
        authSubmitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>Processing...</span>';
        if(authError) authError.classList.add('hidden');
        if(authSuccess) authSuccess.classList.add('hidden');
        
        try {
            if (isResetPasswordMode) {
                // Send Password Reset Link via Supabase
                const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
                    redirectTo: window.location.origin + window.location.pathname
                });
                if (error) throw error;
                if(authSuccess) {
                    authSuccess.innerText = `Password reset link sent to ${email}! Please check your inbox or spam folder.`;
                    authSuccess.classList.remove('hidden');
                }
            } else if (isSignUpMode) {
                const { data, error } = await supabaseClient.auth.signUp({ email, password });
                if (error) throw error;
                if (data?.user?.identities?.length === 0) {
                    throw new Error("User already exists. Please sign in.");
                }
                alert("Account created successfully!");
                closeAuthModal();
                if (typeof pendingActionAfterAuth === 'function') {
                    const action = pendingActionAfterAuth;
                    pendingActionAfterAuth = null;
                    setTimeout(action, 400);
                }
            } else {
                const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
                if (error) throw error;
                closeAuthModal();
                if (typeof pendingActionAfterAuth === 'function') {
                    const action = pendingActionAfterAuth;
                    pendingActionAfterAuth = null;
                    setTimeout(action, 400);
                }
            }
        } catch (error) {
            authError.innerText = error.message;
            authError.classList.remove('hidden');
        } finally {
            authSubmitBtn.disabled = false;
            authSubmitBtn.innerHTML = '<span>' + originalText + '</span>';
        }
    });
}

// Logout
if(navLogoutBtn) {
    navLogoutBtn.addEventListener('click', async () => {
        if(supabaseClient) {
            await supabaseClient.auth.signOut();
            window.location.reload();
        }
    });
}

// Listen to Auth State changes
if (typeof supabaseClient !== 'undefined') {
    supabaseClient.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;
        
        // Ensure nav elements exist (they might be hidden on mobile)
        const desktopLoginBtns = document.querySelectorAll('#nav-login-btn');
        const desktopUserMenus = document.querySelectorAll('#nav-user-menu');
        
        if (currentUser) {
            desktopLoginBtns.forEach(btn => btn.classList.add('hidden'));
            desktopUserMenus.forEach(menu => menu.classList.remove('hidden'));
            
            // Try to set avatar if google auth was used (fallback to default)
            const avatars = document.querySelectorAll('#nav-avatar');
            const fallbacks = document.querySelectorAll('#nav-avatar-fallback');
            
            if (currentUser.user_metadata?.avatar_url) {
                avatars.forEach(a => { a.src = currentUser.user_metadata.avatar_url; a.classList.remove('hidden'); });
                fallbacks.forEach(f => f.classList.add('hidden'));
            } else {
                avatars.forEach(a => a.classList.add('hidden'));
                fallbacks.forEach(f => f.classList.remove('hidden'));
            }
        } else {
            desktopLoginBtns.forEach(btn => btn.classList.remove('hidden'));
            desktopUserMenus.forEach(menu => menu.classList.add('hidden'));
        }
    });
}










// Google OAuth Login
const googleLoginBtn = document.getElementById('google-login-btn');
const modalGoogleLoginBtn = document.getElementById('modal-google-login-btn');

async function triggerGoogleLogin() {
    try {
        const { data, error } = await supabaseClient.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin + window.location.pathname
            }
        });
        if (error) throw error;
    } catch (error) {
        if (authError) {
            authError.textContent = error.message;
            authError.classList.remove('hidden');
        } else {
            alert(error.message);
        }
    }
}

if (googleLoginBtn) googleLoginBtn.addEventListener('click', triggerGoogleLogin);
if (modalGoogleLoginBtn) modalGoogleLoginBtn.addEventListener('click', triggerGoogleLogin);


// Fetch Dynamic Runner of the Month
async function fetchRunnerOfTheMonth() {
    try {
        if (typeof supabaseClient === 'undefined') return;
        const { data, error } = await supabaseClient
            .from('runner_of_the_month')
            .select('*')
            .eq('id', 1)
            .single();
            
        if (data) {
            const nameEl = document.getElementById('spotlight-name');
            const descEl = document.getElementById('spotlight-desc');
            const imgEl = document.getElementById('spotlight-img');
            
            if (nameEl) nameEl.textContent = data.name;
            if (descEl) descEl.textContent = " + data.quote + ";
            if (imgEl && data.image_url) imgEl.src = data.image_url;
        }
    } catch (e) {
        console.log('Using static fallback for Runner of the Month.');
    }
}
fetchRunnerOfTheMonth();


// Razorpay Integration
async function triggerRazorpay(btn) {
    alert("Official ECIL Runners merchandise is currently SOLD OUT. Please stay tuned for our next batch drop!");
    return;

    const title = btn.getAttribute('data-title');
    const priceStr = btn.getAttribute('data-price');
    // Extract numbers from price string (e.g. '?500' -> 500)
    let amountStr = priceStr.replace(/\D/g, '');
    let amount = parseInt(amountStr, 10);
    
    if (isNaN(amount) || amount <= 0) {
        amount = 500; // Fallback to 500 INR
    }

    // Optional: prompt for size
    const size = prompt("What size would you like? (S, M, L, XL, XXL)");
    if (!size) return;

        // Dynamic Razorpay Key: uses Live key if configured, otherwise falls back to test key
    const RAZORPAY_KEY = window.ENV_RAZORPAY_KEY || "rzp_test_TiuzwhnFy7axHJ";

    var options = {
        "key": RAZORPAY_KEY,
        "amount": (amount * 100).toString(),
        "currency": "INR",
        "name": "ECIL Runners Society",
        "description": title + " (Size: " + size + ")",
        "image": window.location.origin + "/assets/logo.png",
        "handler": async function (response) {
            alert("Payment Successful! Payment ID: " + response.razorpay_payment_id);
            
            // Save to database
            try {
                await supabaseClient.from('merch_orders').insert([{
                    user_id: currentUser.id,
                    item_name: title,
                    size: size,
                    amount: amount,
                    razorpay_payment_id: response.razorpay_payment_id,
                    status: 'SUCCESS'
                }]);
                console.log("Order saved to database!");
            } catch (err) {
                console.error("Failed to save order to database:", err);
            }
        },
        "prefill": {
            "name": currentUser.user_metadata?.full_name || "ECIL Runner",
            "email": currentUser.email
        },
        "theme": {
            "color": "#F97316"
        }
    };
    var rzp1 = new Razorpay(options);
    rzp1.on('payment.failed', function (response){
        alert("Payment Failed. Reason: " + response.error.description);
    });
    rzp1.open();
}




// --- IQ301 SEAMLESS REGISTRATION MODAL LOGIC ---
let pendingActionAfterAuth = null;

// --- REGISTRATIONS CLOSED ANNOUNCEMENT MODAL ---
function openRegistrationsClosedModal() {
    const modal = document.getElementById('closed-announcement-modal');
    const content = document.getElementById('closed-announcement-modal-content');
    if (!modal) return;
    
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('scale-95');
            content.classList.add('scale-100');
        }
    }, 20);
}
window.openRegistrationsClosedModal = openRegistrationsClosedModal;

function closeRegistrationsClosedModal() {
    const modal = document.getElementById('closed-announcement-modal');
    const content = document.getElementById('closed-announcement-modal-content');
    if (!modal) return;

    modal.classList.add('opacity-0');
    if (content) {
        content.classList.remove('scale-100');
        content.classList.add('scale-95');
    }
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);
}
window.closeRegistrationsClosedModal = closeRegistrationsClosedModal;

// Automatically show the Registrations Closed popup when anyone opens the website
document.addEventListener('DOMContentLoaded', () => {
    // Show closed announcement popup shortly after load
    setTimeout(() => {
        openRegistrationsClosedModal();
    }, 400);
});

async function openRegistrationPortal(url = 'https://ecilrunners.iq301.in/') {
    // Registrations are closed; inform the user directly via modal
    openRegistrationsClosedModal();
}
window.openRegistrationPortal = openRegistrationPortal;

function closeIQ301Modal() {
    const modal = document.getElementById('iq301-modal');
    const content = document.getElementById('iq301-modal-content');
    const frame = document.getElementById('iq301-frame');

    if (!modal) return;
    modal.classList.add('opacity-0');
    if (content) content.classList.add('scale-95');

    setTimeout(() => {
        modal.classList.add('hidden');
        if (frame) frame.src = '';
    }, 300);
}

// --- EVENT RSVP LOGIC ---
async function rsvpForEvent(eventId, buttonElement) {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
        pendingActionAfterAuth = () => rsvpForEvent(eventId, buttonElement);
        const authSub = document.getElementById('auth-subtitle');
        if (authSub) authSub.textContent = 'Please sign in to RSVP for events.';
        openAuthModal();
        return;
    }

    const originalHtml = buttonElement.innerHTML;
    buttonElement.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    buttonElement.disabled = true;

    try {
        const { error } = await supabaseClient.from('event_registrations').insert([
            { 
                event_id: eventId, 
                user_id: user.id, 
                status: 'registered',
                user_name: user.user_metadata?.full_name || 'Unknown Runner',
                user_email: user.email || ''
            }
        ]);

        if (error) {
            if (error.code === '23505') { // Unique violation
                alert("You are already registered for this event!");
                buttonElement.innerHTML = '<i class="fas fa-check"></i> Registered';
                buttonElement.classList.replace('bg-[#F97316]', 'bg-green-500');
            } else {
                throw error;
            }
        } else {
            alert("RSVP Successful! See you there!");
            buttonElement.innerHTML = '<i class="fas fa-check"></i> Registered';
            buttonElement.classList.replace('bg-[#F97316]', 'bg-green-500');
        }
    } catch (err) {
        console.error("RSVP error:", err);
        alert("Failed to RSVP. Please try again.");
        buttonElement.innerHTML = originalHtml;
        buttonElement.disabled = false;
    }
}








