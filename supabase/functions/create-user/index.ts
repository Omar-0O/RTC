import {
    assertCanAssignRole,
    assertCanCreateUsers,
    assertDelegatedRequesterHasBranch,
    assertJsonRequest,
    corsHeaders,
    createAdminClient,
    getErrorMessage,
    getErrorStatus,
    getRequesterContext,
    httpError,
    isGlobalAdmin,
    json,
    normalizeRole,
    type AppRole,
} from '../_shared/authz.ts'
import {
    BranchEmailError,
    CENTRAL_EMAIL_TAG,
    buildBranchEmail,
    isBranchlessRole,
    usesCentralEmailTag,
} from '../_shared/branchEmail.ts'

interface CreateUserBody {
    email: string;
    password?: string;
    fullName?: string;
    fullNameAr?: string;
    role?: string;
    committeeId?: string | null;
    branchId?: string | null;
    phone?: string;
    level?: string;
    joinDate?: string;
    birthDate?: string | null;
    attendedMiniCamp?: boolean | null;
    attendedCamp?: boolean | null;
    isAshbal?: boolean;
}

const BRANCH_ROLE_MANAGERS = new Set<AppRole>([
    'branch_admin',
    'head_hr',
    'hr',
    'supervisor',
])

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        assertJsonRequest(req)

        let body: CreateUserBody
        try {
            body = await req.json() as CreateUserBody
        } catch (cause) {
            throw new Error('Invalid JSON body', { cause })
        }

        const {
            email,
            password,
            fullName,
            fullNameAr,
            role,
            committeeId,
            branchId,
            phone,
            level,
            joinDate,
            birthDate,
            attendedMiniCamp,
            attendedCamp,
            isAshbal,
        } = body

        if (!email?.trim()) {
            throw httpError('Email is required', 400)
        }

        const supabaseAdmin = createAdminClient()
        const requester = await getRequesterContext(req, supabaseAdmin)

        assertCanCreateUsers(requester)
        assertDelegatedRequesterHasBranch(requester)

        const targetRole = normalizeRole(role)
        assertCanAssignRole(requester, targetRole)

        const requesterIsGlobal = isGlobalAdmin(requester.roles)
        const requesterIsBranchManager = requester.roles.some((r) => BRANCH_ROLE_MANAGERS.has(r))

        if (
            isAshbal &&
            !requesterIsGlobal &&
            !requesterIsBranchManager &&
            targetRole !== 'volunteer'
        ) {
            throw httpError('Forbidden: ashbal managers can only create volunteer accounts', 403)
        }

        const isBranchlessTarget = isBranchlessRole(targetRole)
        const useCentralTag = usesCentralEmailTag(targetRole)
        const requestedBranchId = branchId?.trim() || null
        let resolvedBranchId: string | null = null

        if (isBranchlessTarget) {
            // Global Admin & Technical Director are central roles across all branches (no branch or committee)
            resolvedBranchId = null
        } else if (requesterIsGlobal) {
            resolvedBranchId = requestedBranchId || requester.branchId
            if (requestedBranchId) {
                const { data: branchRow, error: branchError } = await supabaseAdmin
                    .from('branches')
                    .select('id')
                    .eq('id', requestedBranchId)
                    .maybeSingle()

                if (branchError) {
                    throw httpError(`Database error verifying branch: ${branchError.message}`, 500)
                }
                if (!branchRow) {
                    throw httpError('Invalid branchId: branch not found', 400)
                }
            }
        } else {
            if (requestedBranchId && requestedBranchId !== requester.branchId) {
                throw httpError('Forbidden: cannot create user outside your branch scope', 403)
            }
            resolvedBranchId = requester.branchId
        }

        const normalizedCommitteeId =
            isBranchlessTarget || !committeeId || committeeId === 'general' ? null : committeeId.trim()

        if (!isBranchlessTarget && !resolvedBranchId) {
            throw httpError('Branch is required to create a user', 400)
        }

        let emailTag: string | null | undefined = CENTRAL_EMAIL_TAG
        if (!useCentralTag) {
            const { data: tagRow, error: tagError } = await supabaseAdmin
                .from('branches')
                .select('email_tag')
                .eq('id', resolvedBranchId!)
                .maybeSingle()

            if (tagError) {
                throw httpError(`Database error verifying branch email tag: ${tagError.message}`, 500)
            }
            emailTag = tagRow?.email_tag
        }

        let finalEmail: string
        try {
            finalEmail = buildBranchEmail(email, emailTag)
        } catch (emailErr) {
            if (emailErr instanceof BranchEmailError) {
                throw httpError(emailErr.message, emailErr.status)
            }
            throw emailErr
        }

        if (normalizedCommitteeId) {
            const { data: committeeRow, error: committeeError } = await supabaseAdmin
                .from('committees')
                .select('id, branch_id')
                .eq('id', normalizedCommitteeId)
                .maybeSingle()

            if (committeeError) {
                throw httpError(`Database error verifying committee: ${committeeError.message}`, 500)
            }
            if (!committeeRow) {
                throw httpError('Invalid committeeId: committee not found', 400)
            }
            if (resolvedBranchId && committeeRow.branch_id !== resolvedBranchId) {
                throw httpError('Forbidden: committee does not belong to target branch', 403)
            }
        }

        const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
            email: finalEmail,
            password,
            email_confirm: true,
            user_metadata: {
                full_name: fullName,
            },
        })

        if (createError) throw createError

        try {
            const { error: insertRoleError } = await supabaseAdmin
                .from('user_roles')
                .upsert(
                    {
                        user_id: userData.user.id,
                        role: targetRole,
                    },
                    { onConflict: 'user_id' },
                )

            if (insertRoleError) console.warn('Role upsert warning:', insertRoleError.message)
        } catch (roleErr) {
            console.error('Role upsert exception:', roleErr)
        }

        try {
            const resolvedLevel = isBranchlessTarget ? 'responsible' : (level || 'under_follow_up')
            const { error: profileError } = await supabaseAdmin
                .from('profiles')
                .update({
                    full_name: fullName,
                    full_name_ar: fullNameAr,
                    committee_id: isBranchlessTarget ? null : normalizedCommitteeId,
                    branch_id: isBranchlessTarget ? null : (resolvedBranchId || undefined),
                    phone: phone || null,
                    level: resolvedLevel,
                    join_date: joinDate || undefined,
                    birth_date: birthDate || null,
                    attended_mini_camp: isBranchlessTarget ? null : (resolvedLevel === 'under_follow_up' ? (attendedMiniCamp ?? false) : null),
                    attended_camp: isBranchlessTarget ? null : (resolvedLevel === 'project_responsible' ? (attendedCamp ?? false) : null),
                    is_ashbal: isBranchlessTarget ? false : Boolean(isAshbal),
                    ...(isBranchlessTarget || targetRole === 'branch_admin' ? { auto_dismissal_enabled: false, is_active: true } : {}),
                })
                .eq('id', userData.user.id)

            if (profileError) console.warn('Profile update warning:', profileError.message)
        } catch (profileErr) {
            console.error('Profile update exception:', profileErr)
        }

        return json({ success: true, user: userData.user })
    } catch (error: unknown) {
        const errorMessage = getErrorMessage(error)
        console.error('Error in create-user:', errorMessage)
        return json({ error: errorMessage, success: false }, getErrorStatus(error))
    }
})
