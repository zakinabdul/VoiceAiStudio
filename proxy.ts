import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getSupabasePublicEnv,
  isSupabaseConfigured,
} from '@/lib/supabase/config';

export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured()) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const { url, anonKey } = getSupabasePublicEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  const path = request.nextUrl.pathname;
  // Only refresh cookies on workspace routes. The server verifies the user and
  // membership before any data read. Never authorize from getSession().
  if (
    /^\/(?:calls(?:\/[^/]+)?|customers(?:\/[^/]+)?|leads|follow-ups|agents|analytics|settings)?\/?$/.test(
      path,
    )
  ) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      const login = new URL('/login', request.url);
      login.searchParams.set('next', path);
      return NextResponse.redirect(login);
    }
    return response;
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const publicRoutes = [
    '/login',
    '/signup',
    '/forgot-password',
    '/auth/callback',
    '/auth/confirm',
  ];

  if (
    !user &&
    !publicRoutes.some(
      (route) => path === route || path.startsWith(`${route}/`),
    )
  ) {
    const destination = new URL('/login', request.url);
    destination.searchParams.set('next', path);
    return NextResponse.redirect(destination);
  }

  if (user && ['/login', '/signup', '/forgot-password'].includes(path)) {
    const { data: membership } = await supabase
      .from('business_members')
      .select('id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();
    return NextResponse.redirect(
      new URL(membership ? '/' : '/onboarding', request.url),
    );
  }

  if (
    user &&
    path !== '/operator' &&
    path !== '/onboarding' &&
    path !== '/reset-password' &&
    !path.startsWith('/auth/')
  ) {
    const { data: membership } = await supabase
      .from('business_members')
      .select('id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();
    if (!membership)
      return NextResponse.redirect(new URL('/onboarding', request.url));
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2)$).*)',
  ],
};
