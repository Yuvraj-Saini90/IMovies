import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'
import { useAsyncResource } from '../hooks/useAsyncResource.js'
import { fetchProfile, updateProfile } from '../services/authService.js'
import { extractErrorMessage } from '../services/api.js'
import { formatDateIST } from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'

export default function ProfilePage() {
  const { user, logout, updateUserState } = useAuth()
  const navigate = useNavigate()

  const [nameOverride, setNameOverride] = useState(null)
  const [emailOverride, setEmailOverride] = useState(null)
  const [phoneOverride, setPhoneOverride] = useState(null)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [success, setSuccess] = useState('')

  const handleProfileLoaded = useCallback(
    (data) => {
      if (data?.user) {
        updateUserState(data.user)
      }
    },
    [updateUserState]
  )

  const fetchProfileData = useCallback((signal) => fetchProfile(signal), [])
  const {
    data,
    loading,
    error: loadError,
  } = useAsyncResource(fetchProfileData, 'profile', {
    fallbackError: 'Unable to load profile.',
    onSuccess: handleProfileLoaded,
  })

  const loadedUser = data?.user || user
  const name = nameOverride ?? loadedUser?.name ?? ''
  const email = emailOverride ?? loadedUser?.email ?? ''
  const phone = phoneOverride ?? loadedUser?.phone ?? ''
  const error = submitError || loadError

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving) return

    setSubmitError('')
    setSuccess('')
    setSaving(true)
    try {
      const updated = await updateProfile({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
      })
      if (updated.user) {
        updateUserState(updated.user)
        setNameOverride(updated.user.name)
        setEmailOverride(updated.user.email)
        setPhoneOverride(updated.user.phone)
      }
      setSuccess('Profile updated successfully.')
    } catch (err) {
      setSubmitError(extractErrorMessage(err, 'Unable to update profile.'))
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  if (loading) return <Loader message="Loading your profile..." />

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-md-9 col-lg-7">
        <div className="im-card p-4 p-md-5">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h1 className="h3 mb-1">My Profile</h1>
              <p className="im-muted small mb-0">
                Role: <strong className="text-light text-uppercase">{user?.role}</strong> • Joined{' '}
                {formatDateIST(user?.createdAt)}
              </p>
            </div>
            <div className="d-flex gap-2">
              <Link to="/bookings" className="btn btn-sm btn-outline-light">
                My Bookings
              </Link>
              <Link to="/favorites" className="btn btn-sm btn-outline-light">
                Watchlist
              </Link>
            </div>
          </div>

          <ErrorMessage message={error} />
          {success && (
            <div className="alert alert-success py-2 small" role="status">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label htmlFor="profile-name" className="form-label">
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                className="form-control im-input"
                value={name}
                onChange={(e) => setNameOverride(e.target.value)}
                required
              />
            </div>

            <div className="mb-3">
              <label htmlFor="profile-email" className="form-label">
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                className="form-control im-input"
                value={email}
                onChange={(e) => setEmailOverride(e.target.value)}
                required
              />
            </div>

            <div className="mb-4">
              <label htmlFor="profile-phone" className="form-label">
                Phone Number
              </label>
              <input
                id="profile-phone"
                type="tel"
                className="form-control im-input"
                value={phone}
                onChange={(e) => setPhoneOverride(e.target.value)}
                required
              />
            </div>

            <div className="d-flex flex-wrap justify-content-between gap-2">
              <button type="submit" className="btn im-btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button type="button" className="btn btn-outline-danger" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
