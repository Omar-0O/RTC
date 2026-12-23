import {
    assertGlobalAdmin,
    corsHeaders,
    createAdminClient,
    getErrorMessage,
    getErrorStatus,
    getRequesterContext,
    httpError,
    assertJsonRequest,
    json,
} from '../_shared/authz.ts'
import { BranchEmailError, CENTRAL_EMAIL_TAG, buildBranchEmail } from '../_shared/branchEmail.ts'

interface CreateBranchAdminBody {
    branchId?: string
    /** When true, creates the missing admin for every branch that has none. */
    all?: boolean
}

interface BranchRow {
    id: string
    name: string
    name_ar: string
    code: string
    email_tag: string
}

type AdminClient = ReturnType<typeof createAdminClient>

interface BranchAdminResult {
    branchId: string
    branchName: string
    email: string
    created: boolean
    error?: string
}

async function ensureBranchAdmin(
    supabaseAdmin: AdminClient,
    branch: BranchRow,
    password: string,
): Promise<BranchAdminResult> {
    const base = { branchId: branch.id, branchName: branch.name_ar || branch.name }

    let email: string
    try {
        email = buildBranchEmail(branch.code, CENTRAL_EMAIL_TAG)
    } catch (err) {
        const message = err instanceof BranchEmailError ? err.message : getErrorMessage(err)
        return { ...base, email: '', created: false, error: message }
    }

    // Already has a branch admin in this branch -> nothing to do
    const { data: existingProfiles, error: existingError } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('branch_id', branch.id)

    if (existingError) {
        return { ...base, email, created: false, error: `Database error: ${existingError.message}` }
    }

    const branchUserIds = (existingProfiles ?? []).map((row: { id: string }) => row.id)
    if (branchUserIds.length > 0) {
        const { data: adminRoles, error: roleError } = await supabaseAdmin
            .from('user_roles')
            .select('user_id')
            .eq('role', 'branch_admin')
            .in('user_id', branchUserIds)

        if (roleError) {
            return { ...base, email, created: false, error: `Database error: ${roleError.message}` }
        }
        if ((adminRoles ?? []).length > 0) {
            return { ...base, email, created: false }
        }
    }

    const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: `Admin ${branch.name}` },
    })

    if (createError || !userData?.user) {
        return { ...base, email, created: false, error: createError?.message || 'Failed to create user' }
    }

    const userId = userData.user.id

    const { error: roleUpsertError } = await supabaseAdmin
        .from('user_roles')
        .upsert({ user_id: userId, role: 'branch_admin' }, { onConflict: 'user_id' })

    if (roleUpsertError) {
        return { ...base, email, created: false, error: `Role error: ${roleUpsertError.message}` }
    }

    const { error: profileError } = await supabaseAdmin
        .from('profiles')
        .update({
            full_name: `Admin ${branch.name}`,
            full_name_ar: `أدمن ${branch.name_ar}`,
            branch_id: branch.id,
            level: 'responsible',
            auto_dismissal_enabled: false,
            must_change_password: true,
        })
        .eq('id', userId)

    if (profileError) {
        return { ...base, email, created: false, error: `Profile error: ${profileError.message}` }
    }

    return { ...base, email, created: true }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        assertJsonRequest(req)

        let body: CreateBranchAdminBody
        try {
            body = await req.json() as CreateBranchAdminBody
        } catch (cause) {
            throw new Error('Invalid JSON body', { cause })
        }

        const supabaseAdmin = createAdminClient()
        const requester = await getRequesterContext(req, supabaseAdmin)
        assertGlobalAdmin(requester)

        let defaultPassword = Deno.env.get('BRANCH_ADMIN_DEFAULT_PASSWORD')
        if (!defaultPassword) {
            const { data: secretValue, error: secretError } = await supabaseAdmin
                .rpc('get_internal_secret', { p_key: 'BRANCH_ADMIN_DEFAULT_PASSWORD' })
            if (secretError) {
                throw httpError(`Failed to read default password config: ${secretError.message}`, 500)
            }
            if (typeof secretValue === 'string') {
                defaultPassword = secretValue
            }
        }
        if (!defaultPassword || defaultPassword.length < 8) {
            throw httpError('BRANCH_ADMIN_DEFAULT_PASSWORD secret is not configured (min 8 characters)', 500)
        }

        let query = supabaseAdmin.from('branches').select('id, name, name_ar, code, email_tag')
        if (body.all) {
            query = query.eq('is_active', true)
        } else {
            const branchId = body.branchId?.trim()
            if (!branchId) throw httpError('branchId is required', 400)
            query = query.eq('id', branchId)
        }

        const { data: branches, error: branchError } = await query
        if (branchError) {
            throw httpError(`Database error loading branches: ${branchError.message}`, 500)
        }
        if (!branches || branches.length === 0) {
            throw httpError('Branch not found', 404)
        }

        const results: BranchAdminResult[] = []
        for (const branch of branches as BranchRow[]) {
            results.push(await ensureBranchAdmin(supabaseAdmin, branch, defaultPassword))
        }

        const failed = results.filter((r) => r.error)
        return json({ success: failed.length === 0, results })
    } catch (error: unknown) {
        const errorMessage = getErrorMessage(error)
        console.error('Error in create-branch-admin:', errorMessage)
        return json({ error: errorMessage, success: false }, getErrorStatus(error))
    }
})
