import {
    assertCanManageTarget,
    assertJsonRequest,
    corsHeaders,
    createAdminClient,
    getErrorMessage,
    getErrorStatus,
    getRequesterContext,
    getTargetContext,
    json,
} from '../_shared/authz.ts'

interface UpdatePasswordBody {
    userId: string;
    newPassword: string;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        assertJsonRequest(req)

        const { userId, newPassword } = await req.json() as UpdatePasswordBody
        const trimmedPassword = typeof newPassword === 'string' ? newPassword.trim() : ''

        if (!userId?.trim()) {
            return json({ error: 'User ID is required', success: false }, 400)
        }
        if (trimmedPassword.length < 6) {
            return json({ error: 'Password must be at least 6 characters', success: false }, 400)
        }

        const supabaseAdmin = createAdminClient()
        const requester = await getRequesterContext(req, supabaseAdmin)
        const target = await getTargetContext(supabaseAdmin, userId.trim())

        assertCanManageTarget(requester, target)

        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
            userId.trim(),
            { password: trimmedPassword },
        )

        if (updateError) throw updateError

        return json({ success: true, message: 'Password updated successfully' })
    } catch (error: unknown) {
        const errorMessage = getErrorMessage(error)
        console.error('Error in update-user-password:', errorMessage)
        return json({ error: errorMessage, success: false }, getErrorStatus(error))
    }
})
